import { describe, expect, it } from 'vitest';
import { MasterClock } from './masterClock.js';
import { sppToSeconds, TempoEstimator } from './tempo.js';
import {
	framesToSeconds,
	framesToTimecode,
	parseFullFrame,
	QuarterFrameDecoder,
	timecodeToFrames
} from './timecode.js';

const tc = (hours: number, minutes: number, seconds: number, frames: number, rate: number) => ({
	hours,
	minutes,
	seconds,
	frames,
	rate
});

/** The 8 messages of a timecode. */
function quarterFrames(frame: number, rate: number): number[] {
	const t = framesToTimecode(frame, rate);
	return [t.frames, t.seconds, t.minutes, t.hours | (rate << 5)].flatMap((value, i) => [
		(i << 5) | (value & 0xf),
		(i << 5) | 0x10 | (value >> 4)
	]);
}

describe('timecode', () => {
	it('converts every frame of two hours back and forth, at all rates', () => {
		for (const rate of [0, 1, 2, 3]) {
			for (let frame = 0; frame < 216000; frame += 1) {
				if (timecodeToFrames(framesToTimecode(frame, rate)) !== frame) {
					throw new Error(`rate ${rate}, frame ${frame}`);
				}
			}
		}
	});

	it('follows the drop frame rules', () => {
		expect(framesToTimecode(1799, 2)).toEqual(tc(0, 0, 59, 29, 2));
		expect(framesToTimecode(1800, 2)).toEqual(tc(0, 1, 0, 2, 2));
		expect(framesToTimecode(17982, 2)).toEqual(tc(0, 10, 0, 0, 2));
		// One hour of drop frame timecode is one hour of real time
		expect(framesToSeconds(timecodeToFrames(tc(1, 0, 0, 0, 2)), 2)).toBeCloseTo(3600, 2);
	});

	it('reads full frame messages, rate included', () => {
		const message = [0xf0, 0x7f, 0x7f, 1, 1, (1 << 5) | 1, 2, 3, 4, 0xf7];
		expect(parseFullFrame(message)).toEqual(tc(1, 2, 3, 4, 1));
		expect(parseFullFrame([0xf0, 0x7e, 0x7f, 1, 1, 0, 0, 0, 0, 0xf7])).toBeNull();
		expect(parseFullFrame([0xf0, 0x7f, 0x7f, 1, 1])).toBeNull();
	});
});

describe('quarter frames', () => {
	it.each([0, 1, 2, 3])('gives the exact position after each message, rate %i', (rate) => {
		const decoder = new QuarterFrameDecoder();
		const first = 90000;
		const messages = [];
		for (let i = 0; i < 500; i++) messages.push(...quarterFrames(first + i * 2, rate));
		messages.forEach((message, i) => {
			const position = decoder.push(message);
			if (i < 7) expect(position).toBeNull();
			else expect(position).toBe(first + i / 4);
		});
		expect(decoder.rate).toBe(rate);
	});

	it('never mixes two timecodes after a lost message', () => {
		const decoder = new QuarterFrameDecoder();
		const messages = [...quarterFrames(100, 3), ...quarterFrames(102, 3), ...quarterFrames(104, 3)];
		messages.splice(10, 1);
		const positions = messages.map((message) => decoder.push(message));
		expect(positions.slice(7, 10)).toEqual([101.75, 102, 102.25]);
		expect(positions.slice(10, 22).every((position) => position === null)).toBe(true);
		expect(positions[22]).toBe(105.75);
	});
});

describe('tempo', () => {
	const feed = (tempo: TempoEstimator, bpm: number, count: number, from = 0) => {
		let time = from;
		for (let i = 0; i < count; i++) {
			time += 2500 / bpm;
			tempo.push(time + Math.sin(i * 12.9898) * 1.5); // repeatable jitter
		}
		return time;
	};

	it.each([60, 98.5, 120, 127.83, 174])('measures %d BPM despite the jitter', (bpm) => {
		const tempo = new TempoEstimator();
		feed(tempo, bpm, 400);
		expect(tempo.bpm).toBeCloseTo(bpm, 1);
		expect(tempo.locked).toBe(true);
	});

	it('follows a change, and ignores a pause', () => {
		const tempo = new TempoEstimator();
		const end = feed(tempo, 120, 400);
		const later = feed(tempo, 90, 400, end);
		expect(tempo.bpm).toBe(90);
		feed(tempo, 90, 30, later + 5000);
		expect(tempo.bpm).toBeCloseTo(90, 0);
	});

	it('places the Song Position Pointer', () => {
		expect(sppToSeconds(16, 120)).toBe(2);
	});
});

describe('master clock', () => {
	it('filters jitter and single late messages, follows jumps', () => {
		const clock = new MasterClock();
		clock.start(0);
		for (let t = 0; t <= 5000; t += 10) {
			clock.observe(10 + t / 1000, t + Math.abs(Math.sin(t)) * 2);
		}
		expect(Math.abs(clock.at(5000) - 15)).toBeLessThan(0.003);
		clock.observe(14.7, 5010);
		expect(Math.abs(clock.at(5010) - 15.01)).toBeLessThan(0.003);
		for (let t = 5020; t < 5060; t += 10) clock.observe(t / 1000, t);
		expect(clock.at(5060)).toBeCloseTo(5.06, 3);
	});

	it('stands still when stopped', () => {
		const clock = new MasterClock();
		clock.locate(3, 0);
		expect(clock.at(1000)).toBe(3);
		clock.start(1000);
		clock.stop(2500);
		expect(clock.at(9000)).toBe(4.5);
	});
});
