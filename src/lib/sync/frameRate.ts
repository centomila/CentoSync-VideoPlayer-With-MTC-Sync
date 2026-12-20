// What the frame numbers of the DAW really mean.
//
// MTC has only four rate codes, so DAWs use them also for rates they don't describe: 23.976 travels
// as 24, 29.97 non drop as 30 (or as 29.97 drop, in Bitwig). Reading them by the code alone drifts
// by 3.6 s per hour. Here the code is only the first guess.
import type { MtcTimecode } from './timecode.js';

export interface FrameFormat {
	name: string;
	/** Frame numbers in a second of timecode */
	base: number;
	/** Frames in a real second */
	fps: number;
	/** Skips the numbers 00 and 01 every minute, except every tenth one */
	drop: boolean;
	/**
	 * Hours, minutes and seconds are real time, and only the frame number counts frames: the two
	 * change at different moments (01:08:27, 01:09:29, 01:09:01). It's the "29 FPS" of Bitwig.
	 */
	realSeconds: boolean;
}

const format = (
	name: string,
	base: number,
	fps: number,
	drop = false,
	realSeconds = false
): FrameFormat => ({ name, base, fps, drop, realSeconds });

const F23 = format('23.976', 24, 24000 / 1001);
const F24 = format('24', 24, 24);
const F25 = format('25', 25, 25);
const F29 = format('29', 29, 29);
const F2997 = format('29.97', 30, 30000 / 1001);
const F2997_DF = format('29.97 DF', 30, 30000 / 1001, true);
const F2997_BITWIG = format('29.97 Bitwig', 30, 30000 / 1001, false, true);
const F30 = format('30', 30, 30);
const F30_DF = format('30 DF', 30, 30, true);

export const FORMATS = [F23, F24, F25, F29, F2997, F2997_DF, F2997_BITWIG, F30, F30_DF];
/** By MTC rate code, as the standard defines them. */
export const STANDARD_FORMATS = [F24, F25, F2997_DF, F30];
/** What can be behind each code. */
const CANDIDATES = [[F23, F24], [F25], [F29, F2997, F2997_DF, F30, F30_DF]];

export const findFormat = (name: string) => FORMATS.find((item) => item.name === name) ?? null;

/** 24 and 23.976 are 0.1% apart: the measure must be much closer than that to one of them. */
const TOLERANCE = 0.0002;
/**
 * Precision needed, as the spread of the messages over time (ms²): 5 s without interruptions. In a
 * loop each turn is a stretch on its own, and their spreads add up.
 */
const MIN_SPREAD = 1.25e9;
const MAX_SPREAD = 64 * MIN_SPREAD;
/** Frame numbers in a second, by rate code */
const BASES = [24, 25, 30, 30];

/** Is it the timecode after the previous one, that is 2 frames later? Up to 4 with drop frame. */
function follows(previous: MtcTimecode, { seconds, frames, rate }: MtcTimecode): boolean {
	const base = BASES[rate];
	const ahead = (frames - previous.frames + base) % base;
	const second = (seconds - previous.seconds + 60) % 60;
	return rate === previous.rate && ahead >= 2 && ahead <= 4 && second <= 1;
}

/** Learns the format behind each rate code, from the pace of the messages and the numbers used. */
export class FormatDetector {
	private fps: (number | undefined)[] = [];
	private drop: (boolean | undefined)[] = [];
	private realSeconds: boolean[] = [];
	private previous: MtcTimecode | null = null;
	/** The last change of second came without a restart of the frame number. */
	private slipped = false;

	// Least squares of message number over time: current stretch, and sum of the previous ones
	private code = -1;
	private first = 0;
	private count = 0;
	private sumT = 0;
	private sumTT = 0;
	private sumTN = 0;
	private spread = 0;
	private product = 0;

	/** Another DAW, maybe: forget everything. */
	reset(): void {
		this.fps = [];
		this.drop = [];
		this.realSeconds = [];
		this.forget();
		this.interrupt();
	}

	/** The sequence of quarter frames was broken. What was learned stays. */
	interrupt(): void {
		this.previous = null;
		this.slipped = false;
		this.closeStretch();
	}

	private forget(): void {
		this.count = this.sumT = this.sumTT = this.sumTN = 0;
		this.spread = this.product = 0;
	}

	private closeStretch(): void {
		this.measure();
		if (this.count > 1) {
			this.spread += this.currentSpread();
			this.product += this.currentProduct();
		}
		this.count = this.sumT = this.sumTT = this.sumTN = 0;
	}

	private currentSpread = () => this.sumTT - (this.sumT * this.sumT) / this.count;
	// The sum of the message numbers from 0 is count * (count - 1) / 2
	private currentProduct = () => this.sumTN - (this.sumT * (this.count - 1)) / 2;

	private measure(): void {
		if (this.count < 2) return;
		const spread = this.spread + this.currentSpread();
		if (spread < MIN_SPREAD) return;
		const fps = (((this.product + this.currentProduct()) / spread) * 1000) / 4;
		const match = CANDIDATES[Math.min(this.code, 2)].find(
			(item) => Math.abs(fps / item.fps - 1) < TOLERANCE
		);
		if (match) this.fps[this.code] = match.fps;
		if (match || spread > MAX_SPREAD) this.forget();
	}

	format(code: number): FrameFormat {
		if (code < 2) {
			const fps = this.fps[code];
			return CANDIDATES[code].find((item) => item.fps === fps) ?? STANDARD_FORMATS[code];
		}
		const { fps, drop } = STANDARD_FORMATS[code];
		if (this.realSeconds[code]) return F2997_BITWIG;
		const realFps = this.fps[code] ?? fps;
		const realDrop = this.drop[code] ?? drop;
		const options = CANDIDATES[2].filter((item) => item.fps === realFps);
		return options.find((item) => item.drop === realDrop) ?? options[0];
	}

	/**
	 * The second changed and the frame number went on: a jump of a second, or the "29 FPS" of Bitwig
	 * seen for the first time. The frame number tells which one when it restarts, within a second.
	 */
	get undecided(): boolean {
		return (
			this.slipped && this.previous !== null && this.realSeconds[this.previous.rate] === undefined
		);
	}

	/** One more quarter frame, in sequence, at a time in ms. */
	quarterFrame(time: number, code: number): void {
		if (code !== this.code) this.forget();
		this.code = code;
		if (this.count === 0) this.first = time;
		const t = time - this.first;
		const n = this.count++;
		this.sumT += t;
		this.sumTT += t * t;
		this.sumTN += t * n;
		// Every two seconds or so
		if (this.count % 240 === 0) this.measure();
	}

	/** A timecode received: the change of minute tells if there are dropped numbers. */
	timecode(timecode: MtcTimecode): void {
		const { previous } = this;
		this.previous = timecode;
		if (previous && !follows(previous, timecode)) {
			// A jump or a loop, that the sequence of the pieces doesn't show
			this.closeStretch();
			this.slipped = false;
		} else if (previous && timecode.rate >= 2) this.compareSeconds(previous, timecode);
		if (timecode.rate < 2 || timecode.seconds !== 0 || timecode.minutes % 10 === 0) return;
		if (timecode.frames < 2) this.drop[timecode.rate] = false;
		else if (timecode.frames < 4 && previous?.seconds === 59 && previous.frames >= 28) {
			this.drop[timecode.rate] = true;
		}
	}

	/** Do seconds and frame numbers change together? */
	private compareSeconds(previous: MtcTimecode, { seconds, frames, rate }: MtcTimecode): void {
		const newSecond = seconds !== previous.seconds;
		const restarted = frames < previous.frames;
		if (newSecond && !restarted) {
			this.slipped = true;
		} else if (restarted && !newSecond) {
			// Both, one after the other: not a jump
			if (this.slipped) this.realSeconds[rate] = true;
			this.slipped = false;
		} else if (restarted && newSecond) {
			this.slipped = false;
			// Together. In the first half minute, and then every 1001 s, it's so also for Bitwig.
			const total = previous.hours * 3600 + previous.minutes * 60 + previous.seconds + 1;
			const behind = ((total * 30) / 1001) % 30;
			if (behind > 4 && behind < 26) this.realSeconds[rate] = false;
		}
	}
}
