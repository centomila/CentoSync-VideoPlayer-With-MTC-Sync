/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Test videos with a burnt-in clock, to compare the picture with the transport of a DAW.
//
//   node tools/test-videos/generate.mjs                 all the frame rates, 5 minutes each
//   node tools/test-videos/generate.mjs 25 29.97        only these
//   node tools/test-videos/generate.mjs --seconds 10    shorter videos
//
// Needs ffmpeg on the PATH and a monospace TTF font (Consolas by default, else set FONT=path).
// Every value on screen is computed here with integer arithmetic from the frame number, and the
// frames are sent raw to ffmpeg, which only draws the glyphs once and encodes.

import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// A frame rate is num / den frames per second; frame n is shown at n * den / num seconds.
const RATES = {
	23.976: [24000, 1001],
	24: [24, 1],
	25: [25, 1],
	29: [29, 1],
	29.97: [30000, 1001],
	30: [30, 1],
	50: [50, 1],
	60: [60, 1]
};

const W = 1280;
const H = 720;
const SAMPLE_RATE = 48000;
const FONT = process.env.FONT ?? 'C:/Windows/Fonts/consola.ttf';
const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../test-videos');

// The ruler at the bottom: the marker goes from RULER_X to RULER_X + RULER_W in one second.
const RULER_X = 40;
const RULER_W = 1200;

const args = process.argv.slice(2);
const secondsAt = args.indexOf('--seconds');
const seconds = secondsAt < 0 ? 300 : Number(args.splice(secondsAt, 2)[1]);
const names = args.length ? args : Object.keys(RATES).sort((a, b) => a - b);
if (!(Number.isInteger(seconds) && seconds > 0) || names.some((name) => !RATES[name])) {
	console.error(`Usage: node generate.mjs [--seconds N] [${Object.keys(RATES).join(' ')}]`);
	process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'test-videos-'));

// ---- Glyphs ----------------------------------------------------------------

const CHARS = [
	...new Set('0123456789:;.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/()=-+,')
];

/** Draws each character once with ffmpeg and returns their alpha masks. */
function makeFont(size) {
	const cellW = Math.ceil(size * 0.6) + 4;
	const cellH = Math.ceil(size * 1.4);
	const width = cellW * CHARS.length;
	const filters = CHARS.map((char, i) => {
		writeFileSync(join(work, `c${i}.txt`), char);
		return `drawtext=fontfile=font.ttf:textfile=c${i}.txt:expansion=none:fontsize=${size}:fontcolor=white:x=${i * cellW + 2}:y=${Math.round(size * 0.2)}:y_align=font`;
	});
	writeFileSync(join(work, 'filters.txt'), filters.join(',\n'));
	const alpha = execFileSync(
		'ffmpeg',
		// prettier-ignore
		['-v', 'error', '-f', 'lavfi', '-i', `color=black:s=${width}x${cellH},format=gray`,
			'-/filter:v', 'filters.txt', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-color_range', 'pc', '-'],
		{ cwd: work, maxBuffer: width * cellH + 1024 }
	);

	// The mask must go from 0 to 255 whatever range ffmpeg used for the gray frame.
	let black = 255;
	let white = 0;
	for (const v of alpha) {
		if (v < black) black = v;
		if (v > white) white = v;
	}
	for (let i = 0; i < alpha.length; i++) {
		alpha[i] = Math.round(((alpha[i] - black) * 255) / (white - black));
	}

	// Vertical extent of a digit, so that text is placed by the top of its ink.
	const zero = CHARS.indexOf('0') * cellW;
	const inked = [];
	for (let y = 0; y < cellH; y++) {
		if (alpha.subarray(y * width + zero, y * width + zero + cellW).some((v) => v > 127)) {
			inked.push(y);
		}
	}
	// Consolas digits are about 0.55 em wide; all monospace fonts are close to that.
	const advance = Math.round(size * 0.55);
	return { alpha, width, cellW, cellH, advance, top: inked[0], height: inked.at(-1) - inked[0] };
}

// ---- Drawing on a yuv420p frame ---------------------------------------------

/** RGB to BT.709 limited range. */
function yuv(r, g, b) {
	const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return [
		Math.round(16 + (219 * y) / 255),
		Math.round(128 + (224 * (b - y)) / (1.8556 * 255)),
		Math.round(128 + (224 * (r - y)) / (1.5748 * 255))
	];
}

const BACKGROUND = yuv(24, 24, 24);
const DIM_BAR = yuv(48, 48, 48);
const TICK = yuv(170, 170, 170);
const MARKER = yuv(255, 140, 0);
const FLASH = yuv(255, 255, 255);
const FLASH_BAR = yuv(255, 220, 0);

/** x, y, w and h are rounded to even numbers, as the chroma planes are half size. */
function rect(frame, x, y, w, h, [Y, U, V]) {
	x &= ~1;
	y &= ~1;
	w &= ~1;
	h &= ~1;
	for (let row = y; row < y + h; row++) {
		frame.fill(Y, row * W + x, row * W + x + w);
	}
	for (let row = y / 2; row < (y + h) / 2; row++) {
		const u = W * H + row * (W / 2) + x / 2;
		const v = u + (W * H) / 4;
		frame.fill(U, u, u + w / 2);
		frame.fill(V, v, v + w / 2);
	}
}

/** Neutral gray text: only the luma plane changes. `y` is the top of the digits. */
function text(frame, font, x, y, string, luma = 235) {
	const { alpha, width, cellW, cellH, advance, top } = font;
	for (const char of string) {
		if (char !== ' ') {
			const source = CHARS.indexOf(char) * cellW;
			if (source < 0) throw new Error(`No glyph for "${char}"`);
			for (let row = 0; row < cellH; row++) {
				const fy = y - top + row;
				if (fy < 0 || fy >= H) continue;
				for (let col = 0; col < cellW; col++) {
					const a = alpha[row * width + source + col];
					const fx = x - 2 + col;
					if (a === 0 || fx < 0 || fx >= W) continue;
					const i = fy * W + fx;
					frame[i] += Math.round(((luma - frame[i]) * a) / 255);
				}
			}
		}
		x += advance;
	}
}

const centered = (frame, font, y, string, luma) =>
	text(frame, font, Math.round((W - string.length * font.advance) / 2), y, string, luma);

// ---- Values on screen -------------------------------------------------------

const pad = (value, length) => String(value).padStart(length, '0');

/** m:ss.mmm of frame n, truncated to the millisecond. */
function realTime(n, num, den) {
	const ms = Math.floor((n * den * 1000) / num);
	return `${Math.floor(ms / 60000)}:${pad(Math.floor(ms / 1000) % 60, 2)}.${pad(ms % 1000, 3)}`;
}

/** hh:mm:ss:ff counting `base` frames for each second of timecode. */
function timecode(n, base, separator = ':') {
	const s = Math.floor(n / base);
	return `${pad(Math.floor(s / 3600), 2)}:${pad(Math.floor(s / 60) % 60, 2)}:${pad(s % 60, 2)}${separator}${pad(n % base, 2)}`;
}

/** 29.97 drop frame: numbers 00 and 01 are skipped every minute, except every tenth one. */
function dropFrame(n) {
	const tens = Math.floor(n / 17982);
	const rest = n % 17982;
	const skipped = 18 * tens + (rest < 2 ? 0 : 2 * Math.floor((rest - 2) / 1798));
	return timecode(n + skipped, 30, ';');
}

/** bar.beat.sixteenth at 120 BPM in 4/4: a sixteenth lasts 1/8 s. */
function position(n, num, den) {
	const sixteenths = Math.floor((n * den * 8) / num);
	return `${Math.floor(sixteenths / 16) + 1}.${(Math.floor(sixteenths / 4) % 4) + 1}.${(sixteenths % 4) + 1}`;
}

// ---- Video ------------------------------------------------------------------

function background(fonts, name, num, den) {
	const frame = Buffer.alloc((W * H * 3) / 2);
	rect(frame, 0, 0, W, H, BACKGROUND);
	text(frame, fonts.label, RULER_X, 90, 'REAL TIME  m:ss.mmm', 160);
	text(frame, fonts.label, W - 340, 90, `${num}/${den} frame/s`, 160);

	if (name === '29.97') {
		text(frame, fonts.label, RULER_X, 340, 'TC DROP FRAME', 160);
		text(frame, fonts.label, RULER_X, 420, 'TC NON DROP', 160);
	} else {
		text(frame, fonts.label, RULER_X, 340, 'TC (SMPTE)', 160);
	}
	text(frame, fonts.label, RULER_X, 488, 'BITWIG bar.beat.16th', 160);
	text(frame, fonts.label, RULER_X, 505 + fonts.label.height, '120 BPM 4/4', 160);
	text(frame, fonts.label, RULER_X, 572, 'FRAME (from 0)', 160);

	text(
		frame,
		fonts.medium,
		W - 40 - `${name} fps`.length * fonts.medium.advance,
		564,
		`${name} fps`
	);

	// Ruler, one tick every 100 ms.
	rect(frame, RULER_X, 690, RULER_W, 2, TICK);
	for (let i = 0; i <= 10; i++) {
		const x = RULER_X + (RULER_W / 10) * i;
		rect(frame, x - 2, 634, 4, 58, TICK);
		const label = i === 10 ? '1s' : `.${i}`;
		text(
			frame,
			fonts.label,
			x - Math.round((label.length * fonts.label.advance) / 2),
			698,
			label,
			190
		);
	}
	return frame;
}

function draw(frame, fonts, name, n, num, den) {
	// First frame at or after each whole second: the whole second is in (previous pts, pts].
	const second = Math.floor((n * den) / num);
	const flash = n === 0 || second > Math.floor(((n - 1) * den) / num);
	rect(frame, 0, 0, W, 72, flash ? (second % 2 === 0 ? FLASH_BAR : FLASH) : DIM_BAR);

	centered(frame, fonts.huge, 134, realTime(n, num, den));

	const base = Math.round(num / den);
	const x = 360;
	if (name === '29.97') {
		text(frame, fonts.large, x, 326, dropFrame(n));
		text(frame, fonts.medium, x, 410, timecode(n, 30), 200);
	} else {
		text(frame, fonts.large, x, 326, timecode(n, base));
	}
	text(frame, fonts.large, x, 484, position(n, num, den));
	text(frame, fonts.medium, x, 564, pad(n, 5));

	// The marker is centered on the position of the frame inside its second.
	const phase = ((n * den) % num) / num;
	rect(frame, RULER_X + Math.round(phase * RULER_W) - 4, 628, 8, 64, MARKER);
}

// ---- Audio ------------------------------------------------------------------

/**
 * A 60 ms beep starting on the exact sample of each whole second, higher on the first beat of
 * each bar (even seconds). Returns the AAC stream in ADTS, without its priming frame.
 */
function makeAudio(samples) {
	const pcm = Buffer.alloc(samples * 2);
	const length = 0.06 * SAMPLE_RATE;
	for (let second = 0; second * SAMPLE_RATE < samples; second++) {
		const frequency = second % 2 === 0 ? 1600 : 800;
		for (let i = 0; i < length && second * SAMPLE_RATE + i < samples; i++) {
			const envelope = Math.min(1, (i + 1) / 24, (length - i) / 240);
			const value = 0.6 * envelope * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE);
			pcm.writeInt16LE(Math.round(value * 32767), (second * SAMPLE_RATE + i) * 2);
		}
	}
	writeFileSync(join(work, 'audio.pcm'), pcm);
	execFileSync(
		'ffmpeg',
		// prettier-ignore
		['-v', 'error', '-y', '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', 'audio.pcm',
			'-c:a', 'aac', '-b:a', '160k', '-aac_pns', '0', '-f', 'adts', 'audio.aac'],
		{ cwd: work }
	);
	// The encoder delays the sound by 1024 samples, exactly its first packet. MP4 would need an
	// edit list to skip it, which not every player honours: drop the packet instead. The price
	// is the first beep, at 0:00, whose first 10 ms are lost; all the others are intact.
	const adts = readFileSync(join(work, 'audio.aac'));
	const firstFrameLength = ((adts[3] & 3) << 11) | (adts[4] << 3) | (adts[5] >> 5);
	writeFileSync(join(work, 'audio.aac'), adts.subarray(firstFrameLength));
}

// ---- Encoding ---------------------------------------------------------------

async function encode(fonts, name) {
	const [num, den] = RATES[name];
	const frames = Math.ceil((seconds * num) / den);
	makeAudio(Math.round((frames * den * SAMPLE_RATE) / num));

	const file = join(OUT_DIR, `sync-${name}fps.mp4`);
	const keyint = String(Math.round(num / den / 2));
	const ffmpeg = spawn(
		'ffmpeg',
		// prettier-ignore
		['-v', 'error', '-y',
			'-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${W}x${H}`, '-framerate', `${num}/${den}`, '-i', '-',
			'-i', join(work, 'audio.aac'),
			'-map', '0:v', '-map', '1:a',
			'-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
			'-bf', '0', '-g', keyint, '-keyint_min', keyint, '-sc_threshold', '0',
			'-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
			'-c:a', 'copy', '-bsf:a', 'aac_adtstoasc',
			// A time base that holds the duration of a frame exactly.
			'-video_track_timescale', String(num < 1000 ? num * 1000 : num),
			'-use_editlist', '0', '-movflags', '+faststart', file],
		{ stdio: ['pipe', 'inherit', 'inherit'] }
	);
	const closed = once(ffmpeg, 'close');

	const still = background(fonts, name, num, den);
	for (let n = 0; n < frames; n++) {
		// A new buffer for each frame: the stream keeps it until it is written.
		const frame = Buffer.from(still);
		draw(frame, fonts, name, n, num, den);
		if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, 'drain');
	}
	ffmpeg.stdin.end();
	const [code] = await closed;
	if (code !== 0) throw new Error(`ffmpeg exited with ${code} on ${file}`);
	console.log(`${file}  ${frames} frames`);
}

try {
	copyFileSync(FONT, join(work, 'font.ttf'));
	mkdirSync(OUT_DIR, { recursive: true });
	const fonts = {
		huge: makeFont(250),
		large: makeFont(84),
		medium: makeFont(56),
		label: makeFont(26)
	};
	for (const name of names) await encode(fonts, name);
} finally {
	rmSync(work, { recursive: true, force: true });
}
