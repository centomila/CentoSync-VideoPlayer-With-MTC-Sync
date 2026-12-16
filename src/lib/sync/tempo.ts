// Tempo from MIDI clock (24 messages per quarter note).

const BEAT = 24;
const WINDOW = BEAT * 16;
/** Clocks needed before the tempo is precise enough to place a Song Position Pointer. */
const LOCK = BEAT * 4;

/** Relative difference from the known tempo that can still be MIDI jitter, for n clocks. */
const noise = (n: number) => (n <= LOCK ? 0.01 : n <= LOCK * 2 ? 0.0005 : 0.0001);

export class TempoEstimator {
	bpm = 0;
	/** The last change happened in the stream: before it the tempo was really another. */
	changedInStream = false;
	private times: number[] = [];
	private sinceEstimate = 0;
	private skipNext = false;

	get locked(): boolean {
		return this.bpm > 0 && this.times.length > LOCK;
	}

	/** The whole window is measured: it doesn't get more precise than this. */
	get settled(): boolean {
		return this.bpm > 0 && this.times.length > WINDOW;
	}

	reset(): void {
		this.times = [];
		this.sinceEstimate = 0;
	}

	/** The song starts: a tempo chosen while stopped must not be averaged with the previous one. */
	restart(): void {
		this.reset();
		this.changedInStream = false;
		// The first clock can leave with Start, off the pace of the next ones (Reason)
		this.skipNext = true;
	}

	/** Adds a clock received at `time` (ms). Returns true when `bpm` changed. */
	push(time: number): boolean {
		if (this.skipNext) {
			this.skipNext = false;
			return false;
		}
		const times = this.times;
		const last = times[times.length - 1];
		// A hole in the stream (stopped clock, cable) is not a slow beat.
		if (last !== undefined && time - last > 250) this.reset();
		this.times.push(time);
		if (++this.sinceEstimate < BEAT || this.times.length <= BEAT) return false;
		this.sinceEstimate = 0;
		return this.estimate();
	}

	private estimate(): boolean {
		// Forget the old tempo as soon as the last beats clearly disagree with the ones before: the
		// last one for large changes, the last four for small ones.
		for (const [count, difference] of [
			[BEAT, 0.01],
			[LOCK, 0.001]
		]) {
			const before = this.times.slice(0, -count);
			if (before.length <= BEAT * 2 && count === LOCK) continue;
			const recent = slope(this.times.slice(-count - 1));
			const overall = slope(count === LOCK ? before : this.times);
			if (Math.abs(recent / overall - 1) <= difference) continue;
			this.times = this.times.slice(-count - 1);
			this.changedInStream = true;
		}
		if (this.times.length > WINDOW + BEAT) this.times = this.times.slice(-WINDOW - 1);

		const exact = 60000 / (slope(this.times) * BEAT);
		if (this.bpm && Math.abs(exact / this.bpm - 1) < noise(this.times.length)) return false;
		const whole = Math.round(exact);
		// The shorter the window, the larger the error caused by MIDI jitter.
		const tolerance = this.times.length > LOCK ? 0.02 : 0.3;
		const bpm = Math.abs(exact - whole) < tolerance ? whole : Math.round(exact * 100) / 100;
		const changed = bpm !== this.bpm;
		this.bpm = bpm;
		return changed;
	}
}

/** Least squares slope: average interval, robust against the jitter of single messages. */
function slope(times: number[]): number {
	const n = times.length;
	const middle = (n - 1) / 2;
	const origin = times[0];
	let sum = 0;
	for (let i = 0; i < n; i++) sum += (i - middle) * (times[i] - origin);
	return (sum * 12) / (n * (n * n - 1));
}

/** A Song Position Pointer counts sixteenth notes. */
export const sppToSeconds = (spp: number, bpm: number) => (spp * 15) / bpm;
