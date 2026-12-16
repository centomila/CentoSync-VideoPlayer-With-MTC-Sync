// MIDI Time Code decoding. Pure functions and state machines: no DOM, no stores.

/** MTC rate codes, in protocol order. Code 2 is 29.97 drop frame. */
export const MTC_RATES = [24, 25, 29.97, 30] as const;
const REAL_RATES = [24, 25, 30000 / 1001, 30];
const NOMINAL_RATES = [24, 25, 30, 30];
const DROP_FRAME = 2;

export interface Timecode {
	hours: number;
	minutes: number;
	seconds: number;
	frames: number;
	/** 0 = 24, 1 = 25, 2 = 29.97 drop frame, 3 = 30 */
	rate: number;
}

/** Number of frames elapsed since 00:00:00:00. */
export function timecodeToFrames(tc: Timecode): number {
	const minutes = tc.hours * 60 + tc.minutes;
	const count = (minutes * 60 + tc.seconds) * NOMINAL_RATES[tc.rate] + tc.frames;
	// Drop frame skips the numbers 00 and 01 every minute, except every tenth one.
	return tc.rate === DROP_FRAME ? count - 2 * (minutes - Math.floor(minutes / 10)) : count;
}

export function framesToTimecode(frames: number, rate: number): Timecode {
	let count = Math.max(0, Math.floor(frames));
	if (rate === DROP_FRAME) {
		const tens = Math.floor(count / 17982);
		const rest = count % 17982;
		count += 18 * tens + (rest >= 1800 ? 2 * (Math.floor((rest - 1800) / 1798) + 1) : 0);
	}
	const fps = NOMINAL_RATES[rate];
	const seconds = Math.floor(count / fps);
	return {
		hours: Math.floor(seconds / 3600),
		minutes: Math.floor(seconds / 60) % 60,
		seconds: seconds % 60,
		frames: count % fps,
		rate
	};
}

export const framesToSeconds = (frames: number, rate: number) => frames / REAL_RATES[rate];
export const secondsToFrames = (seconds: number, rate: number) => seconds * REAL_RATES[rate];

/**
 * Assembles quarter frame messages (F1 0nnndddd).
 *
 * A timecode is spread over 8 messages sent during 2 frames, and describes the moment of the first
 * one. So it is only usable after all 8 arrived in order, and by then the time has moved on: the
 * position returned is corrected for that, and after the first lock there is one for each message.
 */
export class QuarterFrameDecoder {
	/** Rate code of the last complete timecode, or -1. */
	rate = -1;
	private nibbles = new Uint8Array(8);
	private last = -1;
	private sequence = 0;
	private base = -1;

	reset(): void {
		this.last = -1;
		this.sequence = 0;
		this.base = -1;
	}

	/** Returns the current position in frames, or null until a whole timecode has been received. */
	push(data: number): number | null {
		const piece = (data >> 4) & 7;
		if (this.last >= 0 && piece !== ((this.last + 1) & 7)) {
			// Lost message, jump, or reverse playback: wait for a new complete sequence.
			this.reset();
		}
		this.last = piece;
		this.nibbles[piece] = data & 0xf;
		this.sequence = piece === 0 ? 1 : this.sequence && this.sequence + 1;

		if (this.sequence === 8) {
			const n = this.nibbles;
			this.rate = (n[7] >> 1) & 3;
			this.base = timecodeToFrames({
				frames: n[0] | ((n[1] & 1) << 4),
				seconds: n[2] | ((n[3] & 3) << 4),
				minutes: n[4] | ((n[5] & 3) << 4),
				hours: n[6] | ((n[7] & 1) << 4),
				rate: this.rate
			});
			return this.base + 7 / 4;
		}
		return this.base < 0 ? null : this.base + 2 + piece / 4;
	}
}

/** Parses a full frame message (F0 7F id 01 01 hh mm ss ff F7), sent by a DAW to locate. */
export function parseFullFrame(data: ArrayLike<number>): Timecode | null {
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
