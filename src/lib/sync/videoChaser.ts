// Keeps a <video> element on a moving target.

/** Above this error (s) a seek is quicker than changing speed. */
const SEEK_THRESHOLD = 0.3;
/** Correction starts above START and ends below END, so the speed isn't touched all the time. */
const CORRECT_START = 0.006;
const CORRECT_END = 0.002;
/** Time constant of the correction (s) and its maximum speed change. */
const CORRECT_TIME = 0.4;
const MAX_SPEED_CHANGE = 0.25;
/** Slow files (4K with few key frames, network disks) need more than a second for a seek. */
const MAX_SEEK_LATENCY = 5;
/**
 * After a seek `currentTime` goes on for a moment, then waits for the player: only after this time (ms)
 * it can be believed. A change of speed in the meantime would stop it again.
 */
const SETTLE_TIME = 200;
/** The delay (s) of the player at the start is some hundredths of a second. More is something else. */
const MAX_START_DELAY = 0.15;
/** Timestamps in files are rounded: aim just inside the frame instead of at its edge. */
const FRAME_EDGE = 0.001;

export class VideoChaser {
	/** True while the user paused the video by hand during playback. */
	private suspended = false;
	private running = false;
	private pendingSeek: number | null = null;
	private seekStarted = 0;
	private seekLatency = 0.05;
	/** Time lost (s) by the player when it starts to move, learned at each start */
	private startDelay = 0;
	/** When the video began to move (ms), until the delay is measured */
	private settling: number | null = null;
	private correcting = false;
	private ownPlay = false;
	private ownPause = false;
	/** The video was started and no pause is known: if it's paused, the user did it just now. */
	private started = false;
	private abort = new AbortController();

	constructor(
		private video: HTMLVideoElement,
		/** Current target in seconds. */
		private target: () => number,
		/** True if the video must be held on the target, also against the user. */
		private enforced: () => boolean
	) {
		// Otherwise each change of speed stops the video for 25 ms in Chrome: as much as it corrects
		video.preservesPitch = false;
		const on = (type: string, listener: () => void) =>
			video.addEventListener(type, listener, { signal: this.abort.signal });
		on('seeked', () => this.onSeeked());
		on('loadedmetadata', () => this.onLoaded());
		on('play', () => this.onPlay());
		on('pause', () => {
			const own = this.ownPause;
			this.ownPause = false;
			if (own) return;
			if (video.paused) this.started = false;
			// Not when a stop was followed at once by a start: the event arrives after both.
			if (this.running && video.paused && !video.ended && this.inRange()) this.suspended = true;
		});
	}

	destroy(): void {
		this.abort.abort();
	}

	start(): void {
		this.running = true;
		this.suspended = false;
		if (this.video.readyState === 0) return;
		if (this.inRange()) this.seekAndPlay();
		else this.hold();
	}

	stop(): void {
		this.running = false;
		this.suspended = false;
		this.setSpeed(1);
		this.pause();
		if (this.enforced()) this.seek(this.target() + FRAME_EDGE);
		else this.pendingSeek = null;
	}

	/** The DAW moved to another position. */
	locate(): void {
		if (this.video.readyState === 0 || this.suspended) return;
		if (!this.running) this.seek(this.target() + FRAME_EDGE);
		else if (!this.inRange()) this.hold();
		else if (Math.abs(this.target() - this.video.currentTime) > SEEK_THRESHOLD) {
			this.seekAhead();
		}
	}

	/** Called often while the DAW plays. */
	update(): void {
		const video = this.video;
		if (!this.running || this.suspended || video.readyState === 0) return;
		if (!this.inRange()) {
			if (!video.paused) this.hold();
			return;
		}
		if (video.paused) {
			// The file can end a moment before its nominal duration.
			if (video.ended && video.duration - this.target() < SEEK_THRESHOLD) return;
			// The `pause` event is about to arrive
			if (this.started && !video.ended) return;
			this.seekAndPlay();
			return;
		}
		if (!this.enforced()) {
			this.setSpeed(1);
			return;
		}
		if (video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

		const error = this.target() - video.currentTime;
		const size = Math.abs(error);
		if (size > SEEK_THRESHOLD) {
			this.setSpeed(1);
			this.seekAhead();
			return;
		}
		if (this.settling !== null) {
			if (performance.now() - this.settling < SETTLE_TIME) return;
			this.settling = null;
			const delay = this.startDelay + error * (this.startDelay ? 0.5 : 1);
			this.startDelay = Math.max(0, Math.min(MAX_START_DELAY, delay));
		}
		this.correcting = size > (this.correcting ? CORRECT_END : CORRECT_START);
		const change = Math.max(-MAX_SPEED_CHANGE, Math.min(MAX_SPEED_CHANGE, error / CORRECT_TIME));
		this.setSpeed(this.correcting ? 1 + Math.round(change * 100) / 100 : 1);
	}

	private inRange(): boolean {
		const target = this.target();
		// duration is NaN or Infinity for some files: then only the start is a limit.
		return target >= 0 && !(target >= this.video.duration);
	}

	/** Waits on the first or last frame while the target is outside the video. */
	private hold(): void {
		this.setSpeed(1);
		this.pause();
		this.seek(this.target());
	}

	/** The event arrives later, when the target may be inside the video again. */
	private pause(): void {
		if (this.video.paused) return;
		this.ownPause = true;
		this.started = false;
		this.video.pause();
	}

	private seekAndPlay(): void {
		this.setSpeed(1);
		const far = Math.abs(this.target() - this.video.currentTime) > CORRECT_START;
		// Already in place, but a quick seek gives a better start: the player needs time to move
		const quick = this.startDelay > CORRECT_START && this.seekLatency < MAX_START_DELAY;
		if (far || quick) this.seekAhead();
		else this.settling = performance.now();
		this.ownPlay = this.video.paused;
		this.started = true;
		this.video.play().catch((error: DOMException) => {
			this.ownPlay = false;
			if (this.video.paused) this.started = false;
			// Autoplay blocked: wait for a click on play instead of insisting.
			if (error.name === 'NotAllowedError') this.suspended = true;
		});
	}

	/** Seek to where the target will be when the video moves again. */
	private seekAhead(): void {
		this.setSpeed(1);
		this.settling = null;
		this.seek(this.target() + this.seekLatency + this.startDelay);
	}

	/** One seek at a time: while the video is busy only the last request is kept. */
	private seek(position: number): void {
		const end = Number.isFinite(this.video.duration) ? this.video.duration : Infinity;
		const time = Math.max(0, Math.min(position, end));
		if (this.video.seeking) {
			this.pendingSeek = time;
			return;
		}
		this.pendingSeek = null;
		if (Math.abs(time - this.video.currentTime) < FRAME_EDGE / 2) return;
		this.seekStarted = performance.now();
		this.video.currentTime = time;
	}

	private onSeeked(): void {
		if (this.seekStarted) {
			const latency = Math.min(MAX_SEEK_LATENCY, (performance.now() - this.seekStarted) / 1000);
			if (this.running) {
				// So different that the next seek would miss too: believed at once, else with slow files
				// it takes many seeks to learn it
				const change = latency - this.seekLatency;
				this.seekLatency += change * (Math.abs(change) > SEEK_THRESHOLD / 2 ? 1 : 0.3);
				this.settling = performance.now();
			}
			this.seekStarted = 0;
		}
		if (this.pendingSeek === null) return;
		// The target moved on while the video was busy
		if (this.running && !this.video.paused && this.inRange()) this.seekAhead();
		else this.seek(this.pendingSeek);
	}

	private onLoaded(): void {
		this.pendingSeek = null;
		this.settling = null;
		this.ownPause = false;
		this.started = false;
		if (this.running) this.start();
		else if (this.enforced()) this.seek(this.target() + FRAME_EDGE);
	}

	private onPlay(): void {
		const own = this.ownPlay;
		this.ownPlay = false;
		this.started = !this.video.paused;
		this.suspended = false;
		// Play pressed on the video while the DAW is stopped.
		if (!own && !this.running && this.enforced()) this.seek(this.target());
	}

	private setSpeed(speed: number): void {
		if (speed === 1) this.correcting = false;
		if (this.video.playbackRate !== speed) this.video.playbackRate = speed;
	}
}
