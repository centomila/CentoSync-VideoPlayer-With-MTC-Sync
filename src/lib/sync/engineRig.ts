// Runs the whole engine in Node for the tests: simulated time, MIDI ports and video.
import type { Writable } from 'svelte/store';
import { vi } from 'vitest';
import { Daw, type DawOptions } from '../../../tools/midi-sender/daw.js';

export const PORT = 'loopMIDI Port';
export const CLOCK_PORT = 'loopMIDI Port 2';

/** A <video> reduced to what the chaser uses. As in browsers, events arrive after the call. */
export class FakeVideo extends EventTarget {
	readyState = 4;
	seeking = false;
	paused = true;
	seeks = 0;
	private position = 0;
	private since = 0;
	private rate = 1;

	constructor(
		public duration = 7200,
		/** Time needed by a seek (ms) */
		public seekTime = 30,
		/** Time lost when it starts to move (ms): about 40 in Chrome */
		public startDelay = 0
	) {
		super();
	}

	private settle(): void {
		const now = performance.now();
		if (now < this.since) return;
		if (!this.paused && !this.seeking) {
			this.position = Math.min(
				this.duration,
				this.position + ((now - this.since) / 1000) * this.rate
			);
		}
		this.since = now;
	}

	private emit(type: string): void {
		setTimeout(() => this.dispatchEvent(new Event(type)), 1);
	}

	get ended(): boolean {
		return this.currentTime >= this.duration;
	}

	get currentTime(): number {
		this.settle();
		return this.position;
	}

	set currentTime(value: number) {
		this.settle();
		this.position = value;
		this.seeking = true;
		this.seeks++;
		setTimeout(() => {
			this.since = performance.now() + this.startDelay;
			this.seeking = false;
			this.dispatchEvent(new Event('seeked'));
		}, this.seekTime);
	}

	get playbackRate(): number {
		return this.rate;
	}

	set playbackRate(value: number) {
		this.settle();
		this.rate = value;
	}

	async play(): Promise<void> {
		if (!this.paused) return;
		this.settle();
		this.paused = false;
		this.since = performance.now() + this.startDelay;
		this.emit('play');
	}

	pause(): void {
		if (this.paused) return;
		this.settle();
		this.paused = true;
		this.emit('pause');
	}
}

type Stores = typeof import('../stores.js');

export interface Rig {
	stores: Stores;
	video: FakeVideo;
	/** Lets time pass (ms). */
	run(ms: number): Promise<void>;
	/** Delivers a message now, or at a given time (ms). */
	send(data: number[], time?: number, port?: string): void;
	/** `jitter` gives the delay (ms) of a message that leaves at `time`, none by default. */
	daw(
		options?: Partial<DawOptions> & {
			clock?: boolean | 'same port';
			jitter?: (time: number) => number;
		}
	): Daw;
	/** Position of the DAW according to the engine, in seconds. */
	position(): number;
	set<T>(store: Writable<T>, value: T): void;
	dispose(): void;
}

/** Each rig is a page just opened: the state of the engine's modules is new. */
export async function openRig({
	spp = false,
	duration = 7200,
	seekTime = 30,
	startDelay = 0
} = {}): Promise<Rig> {
	vi.resetModules();
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date']
	});
	// As if the page had been open for a while: time 0 is special for nobody
	vi.advanceTimersByTime(10000);
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
		setTimeout(() => callback(performance.now()), 16)
	);
	vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
	vi.stubGlobal('HTMLMediaElement', { HAVE_CURRENT_DATA: 2 });

	const inputs = new Map(
		[PORT, CLOCK_PORT].map((name) => [
			name,
			{
				name,
				id: name,
				state: 'connected',
				onmidimessage: null as ((event: unknown) => void) | null,
				close: async () => {}
			}
		])
	);
	vi.stubGlobal('navigator', {
		requestMIDIAccess: async () => ({ inputs, onstatechange: null })
	});

	const send = (data: number[], time = performance.now(), port = PORT) => {
		const deliver = () =>
			inputs.get(port)?.onmidimessage?.({ data: new Uint8Array(data), timeStamp: time });
		if (time <= performance.now()) deliver();
		else setTimeout(deliver, time - performance.now());
	};

	const stores = await import('../stores.js');
	const engine = await import('./engine.js');
	if (spp) {
		stores.syncModeIsMTC.set(false);
		stores.selectedMidiInputSPP.set(CLOCK_PORT);
	}
	const stopSync = engine.startSync();
	await vi.advanceTimersByTimeAsync(50);
	const video = new FakeVideo(duration, seekTime, startDelay);
	const detach = engine.attachVideo(video as unknown as HTMLVideoElement);

	// The interface is updated some milliseconds ago: remember when.
	let seen = { position: 0, time: 0 };
	const remember = (position: number) => (seen = { position, time: performance.now() });
	const unsubscribe = spp
		? stores.sppData.subscribe((data) =>
				remember(data.hours * 3600 + data.minutes * 60 + data.seconds + data.milliseconds / 1000)
			)
		: stores.mtcData.subscribe((data) => remember(data.position));
	const daws: Daw[] = [];
	let disposed = false;

	return {
		stores,
		video,
		send,
		run: async (ms) => void (await vi.advanceTimersByTimeAsync(ms)),
		daw({ clock = spp, jitter = () => 0, ...options } = {}) {
			const output = (port: string) => ({
				send: (data: number[], time = performance.now()) => send(data, time + jitter(time), port)
			});
			const timecode = output(PORT);
			const daw = new Daw(
				timecode,
				clock === 'same port' ? timecode : clock ? output(CLOCK_PORT) : null,
				{ rate: 3, bpm: 120, transportMessages: true, ...options }
			);
			daws.push(daw);
			return daw;
		},
		position() {
			const age = performance.now() - seen.time;
			// While playing it's published at least every 50 ms
			return seen.position + (age < 60 ? age / 1000 : 0);
		},
		set: (store, value) => store.set(value),
		dispose() {
			if (disposed) return;
			disposed = true;
			daws.forEach((daw) => daw.dispose());
			unsubscribe();
			detach();
			stopSync();
			vi.useRealTimers();
			vi.unstubAllGlobals();
		}
	};
}
