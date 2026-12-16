// A DAW reduced to its transport: sends MTC, MIDI clock and Song Position Pointer like a real one.
import { findFormat, STANDARD_FORMATS, type FrameFormat } from '../../src/lib/sync/frameRate.js';
import { framesToTimecode } from '../../src/lib/sync/timecode.js';

export interface Output {
	send(data: number[], timestamp?: number): void;
}

export interface DawOptions {
	/** MTC rate code: 0 = 24, 1 = 25, 2 = 29.97 drop frame, 3 = 30 */
	rate: number;
	/** Name in frameRate.ts of what is really sent, if it isn't what the code says */
	format?: string;
	bpm: number;
	/** Off: like FL Studio, only quarter frames */
	transportMessages: boolean;
	/** Advance (ms) of the timecode on the transport messages: about 53 in Bitwig */
	lead?: number;
	/** Go back on Stop, announcing it with a full frame before the Stop, as Bitwig does */
	returnTo?: number;
}

/** Messages are given to the driver this much ahead (ms), so timers don't affect their timing. */
const LOOKAHEAD = 60;

export class Daw {
	playing = false;
	private position = 0;
	private startTime = 0;
	private nextQuarter = 0;
	private nextClock = 0;
	/** When the last Stop leaves the queue: nothing may overtake it */
	private stopTime = 0;
	private timer: ReturnType<typeof setInterval>;

	constructor(
		private timecodeOutput: Output | null,
		private clockOutput: Output | null,
		public options: DawOptions
	) {
		this.nextClock = performance.now();
		this.timer = setInterval(() => this.pump(), 10);
	}

	dispose(): void {
		this.stop();
		clearInterval(this.timer);
	}

	/** Position in seconds at a time (ms): the truth to compare the video with. */
	at(time: number): number {
		return this.playing
			? Math.max(this.position, this.position + (time - this.startTime) / 1000)
			: this.position;
	}

	locate(seconds: number): void {
		this.position = seconds;
		if (!this.playing) {
			this.sendPosition(Math.max(performance.now(), this.stopTime + 0.2));
			return;
		}
		// A jump during playback, as a loop: there is no Stop
		const now = performance.now();
		this.pump(now + LOOKAHEAD);
		this.startTime = this.clockOutput ? this.nextClock : now + LOOKAHEAD;
		this.sendPosition(this.startTime - 1 - this.lead);
		this.firstQuarter();
	}

	play(): void {
		if (this.playing) return;
		const now = Math.max(performance.now() + LOOKAHEAD + this.lead, this.stopTime + 2 + this.lead);
		this.pump(now);
		// With a clock running, the song starts on its next tick that isn't already in the queue.
		this.startTime = this.clockOutput ? this.nextClock : now;
		this.sendPosition(this.startTime - 1.5 - this.lead);
		this.playing = true;
		this.firstQuarter();
		this.transport(this.position === 0 ? 0xfa : 0xfb, this.startTime - 1);
		this.pump();
	}

	private get lead(): number {
		return this.options.lead ?? 0;
	}

	private get format(): FrameFormat {
		const { rate, format = '' } = this.options;
		return findFormat(format) ?? STANDARD_FORMATS[rate];
	}

	private firstQuarter(): void {
		const frame = this.position * this.format.fps;
		this.nextQuarter = Math.ceil(frame / 2 - 1e-6) * 8;
	}

	stop(): void {
		if (!this.playing) return;
		// After the timecode already in the queue, also for the position sent ahead
		const now = performance.now() + LOOKAHEAD + 1 + this.lead;
		this.position = this.at(now);
		this.playing = false;
		if (this.options.returnTo !== undefined) {
			this.position = this.options.returnTo;
			this.sendPosition(now - this.lead);
		}
		this.stopTime = now;
		this.transport(0xfc, now);
	}

	private transport(status: number, time: number): void {
		if (!this.options.transportMessages) return;
		this.timecodeOutput?.send([status], time);
		if (this.clockOutput !== this.timecodeOutput) this.clockOutput?.send([status], time);
	}

	private sendPosition(time: number): void {
		const { rate, bpm, transportMessages } = this.options;
		const tc = framesToTimecode(this.position * this.format.fps + 1e-6, this.format);
		if (transportMessages) {
			const hours = (rate << 5) | tc.hours;
			this.timecodeOutput?.send(
				[0xf0, 0x7f, 0x7f, 1, 1, hours, tc.minutes, tc.seconds, tc.frames, 0xf7],
				time
			);
		}
		const spp = Math.round((this.position * bpm) / 15) & 0x3fff;
		this.clockOutput?.send([0xf2, spp & 0x7f, spp >> 7], time);
	}

	private pump(until = performance.now() + LOOKAHEAD): void {
		const { rate, bpm } = this.options;
		const { format } = this;
		while (this.clockOutput && this.nextClock < until) {
			this.clockOutput.send([0xf8], this.nextClock);
			this.nextClock += 2500 / bpm;
		}
		if (!this.timecodeOutput) return;
		while (this.playing) {
			const seconds = this.nextQuarter / 4 / format.fps;
			const time = this.startTime + (seconds - this.position) * 1000 - this.lead;
			if (time >= until) break;
			const piece = this.nextQuarter & 7;
			const tc = framesToTimecode((this.nextQuarter - piece) / 4, format);
			const value = [tc.frames, tc.seconds, tc.minutes, tc.hours | (rate << 5)][piece >> 1];
			const nibble = piece & 1 ? value >> 4 : value & 0xf;
			this.timecodeOutput.send([0xf1, (piece << 4) | nibble], time);
			this.nextQuarter++;
		}
	}
}
