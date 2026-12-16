// Tempo from MIDI clock (24 messages per quarter note).

const BEAT = 24;
const WINDOW = BEAT * 16;
/** Clocks needed before the tempo is precise enough to place a Song Position Pointer. */
const LOCK = BEAT * 4;

export class TempoEstimator {
	bpm = 0;
	private times: number[] = [];
	private sinceEstimate = 0;

	get locked(): boolean {
		return this.bpm > 0 && this.times.length > LOCK;
	}

	reset(): void {
		this.times = [];
		this.sinceEstimate = 0;
	}

	/** Adds a clock received at `time` (ms). Returns true when `bpm` changed. */
	push(time: number): boolean {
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
		const overall = slope(this.times);
		const recent = slope(this.times.slice(-BEAT - 1));
		// Forget the old tempo as soon as the last beat clearly disagrees with the window.
		if (Math.abs(recent / overall - 1) > 0.01) this.times = this.times.slice(-BEAT - 1);
		else if (this.times.length > WINDOW) this.times = this.times.slice(-WINDOW);

		const exact = 60000 / (slope(this.times) * BEAT);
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
