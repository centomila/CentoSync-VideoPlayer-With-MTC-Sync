// The whole engine, in simulated time. Every test of a bug describes what happened before its fix.
import { afterEach, describe, expect, it } from 'vitest';
import type { Daw } from '../../../tools/midi-sender/daw.js';
import { CLOCK_PORT, openRig, PORT, type Rig } from './engineRig.js';
import { FormatDetector } from './frameRate.js';

let rig: Rig;
afterEach(() => rig.dispose());

/** Video minus DAW, in seconds */
const error = (daw: Daw, offset = 0) => rig.video.currentTime - offset - daw.at(performance.now());

/** Repeatable noise from 0 to 1 */
function noise(seed = 1) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** The nth quarter frame since 00:00:00:00, at 30 fps */
function quarterFrame(n: number): number[] {
	const piece = n & 7;
	const frame = Math.floor(n / 8) * 2;
	const seconds = Math.floor(frame / 30);
	const values = [
		frame % 30,
		seconds % 60,
		Math.floor(seconds / 60) % 60,
		(Math.floor(seconds / 3600) % 24) | (3 << 5)
	];
	const value = values[piece >> 1];
	return [0xf1, (piece << 4) | (piece & 1 ? value >> 4 : value & 0xf)];
}

const fullFrame = (seconds: number) => [0xf0, 0x7f, 0x7f, 1, 1, 3 << 5, 0, seconds, 0, 0xf7];
const pointer = (sixteenths: number) => [0xf2, sixteenths & 0x7f, sixteenths >> 7];

async function sendClock(bpm: number, seconds: number, port = CLOCK_PORT) {
	const now = performance.now() + 1;
	for (let i = 0; i < (seconds * bpm * 24) / 60; i++)
		rig.send([0xf8], now + (i * 2500) / bpm, port);
	await rig.run(seconds * 1000);
}

describe('engine: MTC', () => {
	it('plays and stops with the DAW, also when the clock is on the same port', async () => {
		rig = await openRig();
		rig.set(rig.stores.selectedMidiInputSPP, PORT);
		const daw = rig.daw({ clock: 'same port', lead: 53 });
		daw.locate(7);
		daw.play();
		await rig.run(4000);
		expect(Math.abs(error(daw))).toBeLessThan(0.01);
		daw.stop();
		await rig.run(300);
		expect(rig.video.paused).toBe(true);
		expect(Math.abs(error(daw))).toBeLessThan(0.01);
		// Stop twice, as with the stop button pressed again
		rig.send([0xfc]);
		await rig.run(300);
		expect(Math.abs(error(daw))).toBeLessThan(0.01);
	});

	it.each([
		[0, 250],
		[53, 500],
		[158, 250],
		[158, 1000]
	])('follows loops, with a lead of %i ms and a loop of %i ms', async (lead, length) => {
		rig = await openRig();
		const daw = rig.daw({ lead });
		daw.locate(10);
		daw.play();
		await rig.run(500);
		for (let i = 0; i < 10; i++) {
			daw.locate(10);
			await rig.run(length);
		}
		await rig.run(2000);
		expect(Math.abs(error(daw))).toBeLessThan(0.01);
	});

	it('follows offset and frame rate changed during playback', async () => {
		rig = await openRig();
		const daw = rig.daw({ lead: 53 });
		daw.locate(20);
		daw.play();
		await rig.run(1000);
		rig.set(rig.stores.videoOffsetSeconds, 5);
		rig.set(rig.stores.mtcFrameRate, '29.97');
		await rig.run(1000);
		rig.set(rig.stores.mtcFrameRate, 'auto');
		await rig.run(2000);
		expect(Math.abs(error(daw, 5))).toBeLessThan(0.01);
	});

	it.each([0.9, 1.1])('follows a varispeed of %f', async (speed) => {
		rig = await openRig();
		rig.set(rig.stores.alternativeMTCStartStop, true);
		const start = performance.now();
		for (let n = 0; n < 1200; n++) rig.send(quarterFrame(n), start + (n * 1000) / 120 / speed);
		await rig.run(8000);
		expect(Math.abs(rig.video.currentTime - 8 * speed)).toBeLessThan(0.06);
	});

	it('wraps at 24 hours', async () => {
		rig = await openRig({ duration: Infinity });
		rig.set(rig.stores.alternativeMTCStartStop, true);
		const start = performance.now();
		const first = 86398 * 120;
		for (let n = 0; n < 720; n++) rig.send(quarterFrame(first + n), start + (n * 1000) / 120);
		await rig.run(1000);
		expect(rig.video.currentTime).toBeCloseTo(86399, 1);
		await rig.run(3000);
		expect(rig.video.currentTime).toBeCloseTo(2, 1);
	});

	// Bitwig with a longer latency than the 53 ms of an empty project, looping from the point where
	// the video starts. Here it takes 59 ms; in Chrome, where messages are handled a bit later, it was
	// seen from 75 to 78 ms, after 2 to 62 loops. The first timecode of the loop puts the target an instant before the
	// video: hold() pauses it, and the `pause` event, that arrives when the target is already inside,
	// is taken for a pause made by the user. The video stays still until the next Start.
	it('a loop from the start of the video freezes it', { timeout: 30000 }, async () => {
		const random = noise();
		rig = await openRig();
		const daw = rig.daw({ lead: 59, jitter: random });
		daw.play();
		for (let i = 0; i < 100; i++) {
			daw.locate(0);
			await rig.run(1000 + random() * 30);
			expect(rig.video.paused).toBe(false);
		}
	});

	// The `pause` event comes a moment after the click: a MIDI message between the two found the video
	// paused and started it again.
	it('a pause made by the user is sometimes ignored', async () => {
		rig = await openRig();
		rig.daw().play();
		await rig.run(2000);
		for (let i = 0; i < 40; i++) {
			rig.video.pause();
			await rig.run(200);
			expect(rig.video.paused).toBe(true);
			void rig.video.play();
			await rig.run(500.3);
			expect(rig.video.paused).toBe(false);
		}
	});

	// The player needs some hundredths of a second to move: without knowing it, the video was late
	// for almost a second after each seek, until a higher speed made up for it.
	it('the delay of the player is learned, and the next starts are on time', async () => {
		rig = await openRig({ startDelay: 40 });
		const daw = rig.daw({ lead: 50 });
		daw.locate(5);
		for (let i = 0; i < 5; i++) {
			daw.play();
			await rig.run(1500);
			daw.stop();
			await rig.run(500);
		}
		daw.play();
		// 60 ms are the advance of the simulated messages, 50 the lead
		await rig.run(60 + 50 + 100);
		for (let i = 0; i < 20; i++) {
			expect(Math.abs(error(daw))).toBeLessThan(0.015);
			await rig.run(50);
		}
	});

	// The correction went on for 200 ms more, and the error it made was taken for a delay of the player
	it('a jump while the speed is being corrected lands in the right place, and the next too', async () => {
		rig = await openRig({ spp: true });
		const daw = rig.daw();
		await rig.run(3000);
		daw.play();
		await rig.run(3000);
		rig.set(rig.stores.videoOffsetSeconds, -0.2);
		await rig.run(100);
		expect(rig.video.playbackRate).toBeLessThan(1);
		for (const position of [30, 60]) {
			daw.locate(position);
			await rig.run(400);
			expect(Math.abs(error(daw, -0.2))).toBeLessThan(0.015);
			await rig.run(3000);
		}
	});

	// Second 8 in the "29 FPS" of Bitwig is 00:00:08:29, that looks like almost 9: compared with it, the
	// lead made no sense and was left in. The same without any position before Start.
	it.each([
		{ rate: 2, format: '29.97 Bitwig', lead: 158 },
		{ rate: 1, fullFrames: false, lead: 158 }
	])('the lead is removed also when the position at Start is unknown: %o', async (options) => {
		rig = await openRig();
		const daw = rig.daw(options);
		daw.locate(8);
		daw.play();
		await rig.run(4000);
		expect(Math.abs(error(daw))).toBeLessThan(0.05);
	});

	// 00:03:22:23 is both the beginning and the end of that second: the position at Start is 1 s off
	it('the lead is removed at the end of a second, with the 29 FPS of Bitwig', async () => {
		rig = await openRig();
		const daw = rig.daw({ rate: 2, format: '29.97 Bitwig', lead: 53 });
		daw.locate(140);
		daw.play();
		await rig.run(6000);
		daw.stop();
		await rig.run(500);
		for (const position of [135.98, 202.97, 116.99, 5.99, 119.99]) {
			daw.locate(position);
			await rig.run(300);
			daw.play();
			await rig.run(2000);
			expect(Math.abs(error(daw))).toBeLessThan(0.035);
			daw.stop();
			await rig.run(400);
		}
	});

	// The first time, the "29 FPS" of Bitwig is read as drop frame. When its seconds change before its
	// frame numbers restart it looked like a jump of a second: the video went there and came back.
	it('the 29 FPS of Bitwig is learned without a jump of the video', async () => {
		rig = await openRig();
		const daw = rig.daw({ rate: 2, format: '29.97 Bitwig', lead: 53 });
		daw.locate(115);
		await rig.run(300);
		daw.play();
		await rig.run(500);
		let worst = 0;
		for (let i = 0; i < 350; i++) {
			await rig.run(10);
			worst = Math.max(worst, Math.abs(error(daw)));
		}
		expect(worst).toBeLessThan(0.2);
		expect(Math.abs(error(daw))).toBeLessThan(0.02);
		expect(rig.video.seeks).toBeLessThanOrEqual(3);
	});

	// The other meaning of a second that changes while the frame numbers go on
	it.each([2, 3])(
		'a jump of one second without a full frame is followed, rate code %i',
		async (rate) => {
			rig = await openRig();
			const daw = rig.daw({ rate, fullFrames: false });
			daw.play();
			await rig.run(2000);
			daw.locate(daw.at(performance.now()) + 1.07);
			await rig.run(1500);
			expect(Math.abs(error(daw))).toBeLessThan(0.02);
		}
	);

	// Bitwig sends a full frame at every loop, and each one restarts the measure of the rate, that
	// needs about 6 s without interruptions: in a loop of 2 or 4 bars it never ends. Here 29.97 non
	// drop travels with the code of 30, one hour into the project: the video is 3.6 s off.
	it('in a short loop the real frame rate is never learned', async () => {
		rig = await openRig();
		const daw = rig.daw({ rate: 3, format: '29.97', lead: 53 });
		daw.locate(3600);
		daw.play();
		for (let i = 0; i < 15; i++) {
			await rig.run(4000);
			daw.locate(3600);
		}
		await rig.run(2000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});

	// Bitwig with a latency of 158 ms, played from a point just before the end of the loop. The full
	// frame arrives when the lead isn't measured yet: then the new position is compared with a clock
	// that is still at the old one, and the lead becomes 0 until the next Start.
	it.each([100, 200])('a jump %i ms after Play loses the lead', async (wait) => {
		rig = await openRig();
		const daw = rig.daw({ lead: 158 });
		daw.locate(20);
		await rig.run(300);
		daw.play();
		await rig.run(wait);
		daw.locate(10);
		await rig.run(3000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});

	// A DAW with buffers of 2048 samples at 48 kHz sends the quarter frames of a buffer together.
	// The first one leaves late, `early` is shorter than the lead by more than the margin, and the
	// lead is discarded: video 138 ms ahead during the whole playback, only for some positions.
	it('with big audio buffers the lead is sometimes discarded', async () => {
		const errors = [];
		for (let i = 0; i < 20; i++) {
			rig = await openRig();
			const daw = rig.daw({ lead: 158, block: 2048 / 48 });
			daw.locate(5 + i * 1.013);
			await rig.run(300);
			daw.play();
			await rig.run(3000);
			errors.push(Math.abs(error(daw)));
			rig.dispose();
		}
		expect(Math.max(...errors)).toBeLessThan(0.07);
	});

	// A 4K file with few key frames, or on a network disk: each seek takes a second. The latency
	// compensated is at most 0.5 s, so after every seek the error is still above the threshold and
	// another one starts: the picture never moves.
	it.each([850, 1000])('seeks of %i ms never end', async (seekTime) => {
		rig = await openRig({ seekTime });
		const daw = rig.daw();
		daw.locate(100);
		daw.play();
		await rig.run(2000);
		daw.locate(200);
		await rig.run(10000);
		rig.video.seeks = 0;
		await rig.run(20000);
		expect(rig.video.seeks).toBe(0);
	});

	// The second seek must already land on the target, whether the file became slower or quicker
	it.each([
		[30, 1000],
		[30, 3000],
		[3000, 30]
	])('after seeks of %i ms, two of %i ms are enough', async (before, after) => {
		rig = await openRig({ seekTime: before });
		const daw = rig.daw();
		daw.locate(100);
		daw.play();
		await rig.run(1000);
		daw.locate(200);
		await rig.run(40000);
		rig.video.seeks = 0;
		rig.video.seekTime = after;
		daw.locate(400);
		await rig.run(2 * after + 400);
		expect(Math.abs(error(daw))).toBeLessThan(0.1);
		expect(rig.video.seeks).toBeLessThanOrEqual(2);
	});

	it('"Always sync" switched on while the DAW is stopped brings the video back', async () => {
		rig = await openRig();
		const daw = rig.daw();
		rig.set(rig.stores.videoAlwaysSync, false);
		daw.locate(56);
		await rig.run(500);
		rig.video.currentTime = 3;
		await rig.run(500);
		rig.set(rig.stores.videoAlwaysSync, true);
		await rig.run(500);
		expect(rig.video.currentTime).toBeCloseTo(56, 1);
	});

	// The DAW crashes or is closed, the cable is unplugged, the computer sleeps: no Stop arrives.
	it('the video plays forever when the DAW disappears', async () => {
		rig = await openRig();
		const daw = rig.daw();
		daw.play();
		await rig.run(2000);
		daw.options.transportMessages = false;
		daw.stop();
		await rig.run(5000);
		expect(rig.video.paused).toBe(true);
	});

	// The page is opened or reloaded, or the port or the mode is chosen, while the DAW plays: the
	// Start has passed, and the quarter frames that keep arriving are ignored until the next one.
	it('a playback already started is not joined', async () => {
		rig = await openRig();
		rig.set(rig.stores.selectedMidiInputMTC, 'DISABLED');
		const daw = rig.daw();
		daw.locate(5);
		daw.play();
		await rig.run(1000);
		rig.set(rig.stores.selectedMidiInputMTC, PORT);
		await rig.run(3000);
		expect(rig.video.paused).toBe(false);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});

	// A DAW that repositions during playback with Stop and Continue, without a full frame. Quarter
	// frames never paused for 100 ms, so `early` is the whole playback and the limit of the lead is
	// 1 s: the jump of half a second is taken for a lead and removed until the next Start.
	it('a short jump made with Stop and Continue is taken for a lead', async () => {
		rig = await openRig();
		const daw = rig.daw({ fullFrames: false });
		daw.play();
		await rig.run(3000);
		daw.stop();
		daw.locate(daw.at(performance.now()) + 0.5);
		daw.play();
		await rig.run(3000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});
});

describe('engine: Alternative Start/Stop', () => {
	const openAlternative = async () => {
		rig = await openRig();
		rig.set(rig.stores.alternativeMTCStartStop, true);
	};

	// Users of Cubase see a full frame at every movement of the cursor while stopped, and quarter
	// frames during playback. The option is needed to start the video, but makes it ignore the former.
	it('the cursor moved while stopped is not followed', async () => {
		await openAlternative();
		rig.send(fullFrame(20));
		await rig.run(500);
		expect(rig.video.currentTime).toBeCloseTo(20, 1);
	});

	// A playback that ended with the last of the 8 pieces (one in eight) is continued by the first
	// piece of the next one: for 60 ms the old timecode is still good, and the video plays there.
	it('a new playback can begin from the place of the old one', async () => {
		await openAlternative();
		const start = performance.now();
		for (let n = 0; n < 240; n++) rig.send(quarterFrame(60 * 120 + n), start + n / 0.12);
		await rig.run(3000);
		expect(rig.video.paused).toBe(true);
		const again = performance.now();
		for (let n = 0; n < 240; n++) rig.send(quarterFrame(10 * 120 + n), again + n / 0.12);
		let old = 0;
		for (let i = 0; i < 200; i++) {
			await rig.run(1);
			if (!rig.video.paused && rig.video.currentTime > 50) old++;
		}
		expect(old).toBe(0);
	});

	// The option left on with a DAW that does send Stop, followed by the quarter frames that were
	// already on their way: the first of them starts the video again for 150 ms.
	it('quarter frames just after a Stop start the video again', async () => {
		await openAlternative();
		const start = performance.now();
		for (let n = 0; n < 242; n++) rig.send(quarterFrame(n), start + n / 0.12);
		rig.send([0xfc], start + 240 / 0.12 - 2);
		await rig.run(2000);
		let plays = 0;
		rig.video.addEventListener('play', () => plays++);
		await rig.run(500);
		expect(plays).toBe(0);
	});

	// Rewind or shuttle: quarter frames in reverse order, as the standard provides. They are never
	// in sequence, so they say no position, but they keep the playback alive: forwards.
	it('during a rewind the video plays forwards', async () => {
		await openAlternative();
		const start = performance.now();
		const turn = 32 * 120;
		for (let n = 0; n < 240; n++) rig.send(quarterFrame(turn - 240 + n), start + n / 0.12);
		for (let n = 1; n < 360; n++) rig.send(quarterFrame(turn - n), start + (240 + n) / 0.12);
		await rig.run(4900);
		expect(rig.video.currentTime).toBeLessThan(32.5);
	});

	// A DAW that loops without full frames (or with the option on, where they are ignored), on a loop
	// of a whole number of timecodes: the sequence of pieces goes on, and the few milliseconds lost
	// at each loop look like a slower rate. 30 becomes 29.97.
	it('loops without interruption are learned as another frame rate', () => {
		const detector = new FormatDetector();
		const seen = new Set<string>();
		for (let n = 0; n < 60 * 120; n++) {
			const loop = Math.floor(n / 480);
			detector.quarterFrame(n / 0.12 + loop * 4, 3);
			const frame = ((n % 480) >> 3) * 2;
			if (n % 8 === 7) {
				const time = { hours: 0, minutes: 0, seconds: 10 + Math.floor(frame / 30) };
				detector.timecode({ ...time, frames: frame % 30, rate: 3 });
			}
			seen.add(detector.format(3).name);
		}
		expect([...seen]).toEqual(['30']);
	});
});

describe('engine: MIDI clock', () => {
	it('follows the sequences of FL Studio, Ableton Live and Logic', async () => {
		rig = await openRig({ spp: true });
		await sendClock(120, 5);
		// FL Studio, on Play
		for (const data of [[0xfa], [0xfc], [0xfb], pointer(64), pointer(64)]) {
			rig.send(data, undefined, CLOCK_PORT);
		}
		await sendClock(120, 5);
		expect(rig.video.currentTime).toBeCloseTo(13, 1);
		// Live, at each loop
		for (const data of [pointer(32), [0xfb]]) rig.send(data, undefined, CLOCK_PORT);
		await sendClock(120, 5);
		expect(rig.video.currentTime).toBeCloseTo(9, 1);
		// Logic, at each cycle
		for (const data of [[0xfc], pointer(16), [0xfb]]) rig.send(data, undefined, CLOCK_PORT);
		await sendClock(120, 5);
		expect(rig.video.currentTime).toBeCloseTo(7, 1);
	});

	// Ableton Live, Ardour, and Cubase and Reason by default, send no clock while stopped. The
	// tempo is changed, then Play from bar 33: at Start the estimator is still "locked" on the tempo
	// of the last playback, so the Song Position Pointer is converted with that one, and forgotten.
	it('a tempo changed while the clock is stopped puts the video elsewhere', async () => {
		rig = await openRig({ spp: true });
		const daw = rig.daw({ bpm: 120, clockWhileStopped: false });
		daw.play();
		await rig.run(10000);
		daw.stop();
		await rig.run(2000);
		daw.options.bpm = 100;
		daw.locate((512 * 15) / 100);
		daw.play();
		await rig.run(10000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});

	// Bitwig and others whose clock never stops: Play within a beat from the change of tempo (12.8 s
	// off), or within 8 s if the change is below 1%, that the estimator averages with the old tempo.
	it.each([
		[100, 300],
		[121, 2000]
	])('tempo changed from 120 to %i, then Play after %i ms', async (bpm, wait) => {
		rig = await openRig({ spp: true });
		const daw = rig.daw({ bpm: 120 });
		await rig.run(10000);
		daw.options.bpm = bpm;
		daw.locate((512 * 15) / bpm);
		await rig.run(wait);
		daw.play();
		await rig.run(20000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});

	// Reason sends a clock together with Start and skips the next one: 41 ms instead of 21. The tempo
	// measured on the first beat was 1% lower, and the video far from its place for some seconds.
	it('the clock skipped by Reason after Start is taken for a slower tempo', async () => {
		rig = await openRig({ spp: true });
		const begin = performance.now();
		const tick = 2500 / 120;
		const clocks = (from: number, to: number, origin: number) => {
			for (let i = from; i < to; i++) {
				rig.send([0xf8], Math.round(origin + i * tick), CLOCK_PORT);
			}
		};
		clocks(0, 400, begin);
		const start = Math.round(begin + 400 * tick - 5);
		rig.send([0xf2, 2000 & 0x7f, 2000 >> 7], start, CLOCK_PORT);
		rig.send([0xfb], start, CLOCK_PORT);
		rig.send([0xf8], start, CLOCK_PORT);
		clocks(2, 500, start);
		await rig.run(start - performance.now() + 100);
		for (let i = 0; i < 90; i++) {
			await rig.run(100);
			const expected = 250 + (performance.now() - start) / 1000;
			expect(Math.abs(rig.position() - expected)).toBeLessThan(0.01);
		}
	});

	// A jump takes no time: the song is at the pointer when Stop, pointer and Continue leave, also if
	// the clock of that moment left just before them. Waiting for the next one lost 21 ms at each loop.
	it.each([-1, 1])(
		'a loop whose first clock leaves %i ms after the jump is late',
		async (delay) => {
			rig = await openRig({ spp: true });
			const begin = performance.now() + 10;
			rig.send([0xf2, 0, 0], begin, CLOCK_PORT);
			rig.send([0xfa], begin, CLOCK_PORT);
			for (let i = 0; i < 1000; i++) rig.send([0xf8], begin + (i * 2500) / 120 + delay, CLOCK_PORT);
			const jump = begin + 8000;
			for (const data of [[0xfc], [0xf2, 0, 0], [0xfb]]) rig.send(data, jump, CLOCK_PORT);
			await rig.run(12000);
			const expected = (performance.now() - jump) / 1000;
			expect(Math.abs(rig.position() - expected)).toBeLessThan(0.005);
		}
	);

	// Far from the start, the same pointer read at another tempo is many seconds away.
	it.each([
		[90, 1000],
		[121, 3000],
		[120.6, 6000],
		[120.2, 5000],
		[119.5, 4000],
		[120.3, 12000],
		[121, 9000],
		[90, 20000]
	])('a tempo changed to %f during playback, after %i ms, moves nothing', async (bpm, wait) => {
		rig = await openRig({ spp: true });
		const daw = rig.daw({ bpm: 120 });
		await rig.run(10000);
		daw.locate(1000);
		daw.play();
		await rig.run(wait);
		daw.options.bpm = bpm;
		await rig.run(20000);
		expect(Math.abs(error(daw))).toBeLessThan(0.04);
	});
});
