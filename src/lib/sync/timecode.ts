// MIDI Time Code decoding. Pure functions and state machines: no DOM, no stores.
import type { FrameFormat } from './frameRate.js';

export interface Timecode {
	hours: number;
	minutes: number;
	seconds: number;
	frames: number;
}

export interface MtcTimecode extends Timecode {
	/** Code in the message: 0 = 24, 1 = 25, 2 = 29.97 drop frame, 3 = 30. See frameRate.ts */
	rate: number;
}

/**
 * Number of frames elapsed since 00:00:00:00. With `realSeconds` a frame number can appear twice in
 * a second, at its beginning and at its end: `near` (frames) tells which one, else it's the first.
 */
export function timecodeToFrames(tc: Timecode, format: FrameFormat, near = 0): number {
	const minutes = tc.hours * 60 + tc.minutes;
	if (format.realSeconds) {
		const seconds = minutes * 60 + tc.seconds;
		const first = Math.floor(seconds * format.fps + 1e-6);
		const ahead = (tc.frames - first) % format.base;
		const frame = first + (ahead < 0 ? ahead + format.base : ahead);
		const again = frame + format.base;
		const exists = again < (seconds + 1) * format.fps - 1e-6;
		return exists && near - frame > again - near ? again : frame;
	}
	const count = (minutes * 60 + tc.seconds) * format.base + tc.frames;
	return format.drop ? count - 2 * (minutes - Math.floor(minutes / 10)) : count;
}

export function framesToTimecode(frames: number, format: FrameFormat): Timecode {
	let count = Math.max(0, Math.floor(frames));
	if (format.drop) {
		const tens = Math.floor(count / 17982);
		const rest = count % 17982;
		count += 18 * tens + (rest >= 1800 ? 2 * (Math.floor((rest - 1800) / 1798) + 1) : 0);
	}
	// The fraction of frame counts here: seconds change also in the middle of a frame
	const seconds = Math.floor(
		format.realSeconds ? Math.max(0, frames) / format.fps + 1e-6 : count / format.base
	);
	return {
		hours: Math.floor(seconds / 3600),
		minutes: Math.floor(seconds / 60) % 60,
		seconds: seconds % 60,
		frames: count % format.base
	};
}

/**
 * Assembles quarter frame messages (F1 0nnndddd).
 *
 * A timecode is spread over 8 messages sent during 2 frames, and describes the moment of the first
 * one. So it is only usable after all 8 arrived in order, and by then the time has moved on:
 * `elapsed` says by how much, and after the first lock there is a position for each message.
 */
export class QuarterFrameDecoder {
	/** Last complete timecode, null until there is one. */
	timecode: MtcTimecode | null = null;
	/** Frames passed since the moment of that timecode. */
	elapsed = 0;
	/** The last message continued the sequence. */
	inSequence = false;
	/** The last message completed a timecode. */
	complete = false;
	/** Pieces received in reverse order, one after the other: rewind. */
	reversed = 0;
	private nibbles = new Uint8Array(8);
	private last = -1;
	private sequence = 0;

	reset(): void {
		this.last = -1;
		this.sequence = 0;
		this.timecode = null;
		this.inSequence = this.complete = false;
		this.reversed = 0;
	}

	push(data: number): void {
		const piece = (data >> 4) & 7;
		const reversed = this.last >= 0 && piece === ((this.last + 7) & 7) ? this.reversed + 1 : 0;
		const inSequence = this.last >= 0 && piece === ((this.last + 1) & 7);
		// Lost message, jump, or reverse playback: wait for a new complete sequence.
		if (!inSequence) this.reset();
		this.reversed = reversed;
		this.inSequence = inSequence;
		this.last = piece;
		this.nibbles[piece] = data & 0xf;
		this.sequence = piece === 0 ? 1 : this.sequence && this.sequence + 1;

		this.complete = this.sequence === 8;
		this.elapsed = 2 + piece / 4;
		if (this.complete) {
			const n = this.nibbles;
			this.timecode = {
				frames: n[0] | ((n[1] & 1) << 4),
				seconds: n[2] | ((n[3] & 3) << 4),
				minutes: n[4] | ((n[5] & 3) << 4),
				hours: n[6] | ((n[7] & 1) << 4),
				rate: (n[7] >> 1) & 3
			};
			this.elapsed = 7 / 4;
		}
	}
}

/** Parses a full frame message (F0 7F id 01 01 hh mm ss ff F7), sent by a DAW to locate. */
export function parseFullFrame(data: ArrayLike<number>): MtcTimecode | null {
	if (data.length < 10 || data[0] !== 0xf0 || data[1] !== 0x7f) return null;
	if (data[3] !== 0x01 || data[4] !== 0x01) return null;
	return {
		hours: data[5] & 0x1f,
		minutes: data[6] & 0x3f,
		seconds: data[7] & 0x3f,
		frames: data[8] & 0x1f,
		rate: (data[5] >> 5) & 3
	};
}
