// The position of the DAW, as a continuous function of time.

/** Differences above this (s) are a jump of the DAW, not jitter. */
const JUMP = 0.1;
/** A jump must be confirmed by this many messages in a row: a single late message is jitter. */
const CONFIRM = 3;
const MIN_GAIN = 0.05;

export class MasterClock {
	running = false;
	private position = 0;
	private time = 0;
	private observations = 0;
	private outliers = 0;

	/** Position in seconds at `time` (ms, same clock as performance.now()). */
	at(time: number): number {
		return this.running ? this.position + (time - this.time) / 1000 : this.position;
	}

	/** The DAW said where it is. */
	locate(position: number, time: number): void {
		this.position = position;
		this.time = time;
		this.observations = 0;
		this.outliers = 0;
	}

	start(time: number): void {
		this.locate(this.at(time), time);
		this.running = true;
	}

	stop(time: number): void {
		this.locate(this.at(time), time);
		this.running = false;
	}

	/** The next observation is taken as it is, however far it is. */
	unlock(): void {
		this.observations = 0;
	}

	/** A timed position received while playing: follows the trend, filters the jitter. */
	observe(position: number, time: number): void {
		const error = position - this.at(time);
		if (this.observations > 0 && Math.abs(error) > JUMP) {
			if (++this.outliers >= CONFIRM) {
				this.locate(position, time);
				this.observations = 1;
			}
			return;
		}
		this.outliers = 0;
		this.observations++;
		const gain = Math.max(MIN_GAIN, 1 / this.observations);
		this.position = this.at(time) + error * gain;
		this.time = time;
	}
}
