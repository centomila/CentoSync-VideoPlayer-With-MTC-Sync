// Connects MIDI, the master clock, the video and the stores shown by the interface.
import { get } from 'svelte/store';
import {
	alternativeMTCStartStop,
	midiInputs,
	mtcData,
	selectedMidiInputMTC,
	selectedMidiInputSPP,
	sppData,
	syncModeIsMTC,
	videoAlwaysSync,
	videoOffsetMinutes,
	videoOffsetSeconds
} from '#lib/stores.js';
import { MasterClock } from './masterClock.js';
import { closeMidi, isMidiSupported, listen, openMidi, type MidiHandler } from './midiInput.js';
import { sppToSeconds, TempoEstimator } from './tempo.js';
import {
	framesToSeconds,
	framesToTimecode,
	MTC_RATES,
	parseFullFrame,
	QuarterFrameDecoder,
	secondsToFrames,
	timecodeToFrames
} from './timecode.js';
import { VideoChaser } from './videoChaser.js';

const DEFAULT_PORT = 'loopMIDI Port';
export const DISABLED = 'DISABLED';
/** Without quarter frames for this long (ms), the DAW has stopped ("Alternative Start/Stop"). */
const MTC_TIMEOUT = 150;
const UPDATE_INTERVAL = 25;
/**
 * Bitwig sends timecode as it computes it, and Start, Stop and clock when the audio is heard: about
 * 50 ms later. Start is the reference, and an advance of the timecode up to this (s) is removed.
 */
const MAX_LEAD = 0.12;
/** For the same reason a full frame can belong to a Stop that arrives within this time (ms). */
const FULL_FRAME_WAIT = 200;
const DEFAULT_BPM = 120;

const clock = new MasterClock();
const quarterFrames = new QuarterFrameDecoder();
const tempo = new TempoEstimator();

let chaser: VideoChaser | null = null;
/** Settings read for every message, kept out of the stores. */
let modeIsMTC = true;
let alternativeStartStop = false;
let alwaysSync = true;
let offset = 0;

let rate = 3;
let rateIsKnown = false;
/** False until the DAW said something: then there is no position to impose on the video. */
let hasPosition = false;
let lastQuarterFrame = 0;
/** Advance of the timecode on the transport messages (s), null until measured after a Start. */
let lead: number | null = 0;
/** Full frame received during playback, waiting to know what it means. */
let pendingLocate: { position: number; time: number } | null = null;
let lastUpdate = 0;

/** Last Song Position Pointer, while the position is still derived from it. */
let spp: number | null = null;
let sppSinceStop = false;
let sppTime = 0;
let waitingFirstClock = false;

const bpm = () => tempo.bpm || DEFAULT_BPM;
const target = () => clock.at(performance.now()) + offset;

// --- Transport -------------------------------------------------------------------------------

function locate(position: number, time: number): void {
	hasPosition = true;
	clock.locate(position, time);
	chaser?.locate();
	requestPublish();
}

function start(time: number): void {
	hasPosition = true;
	clock.start(time);
	// Already locked on the tempo: from here on elapsed time is the truth, also if tempo changes.
	if (tempo.locked) spp = null;
	chaser?.start();
	startTimer();
	requestPublish();
}

function stop(time: number): void {
	sppSinceStop = false;
	spp = null;
	waitingFirstClock = false;
	if (clock.running) {
		clock.stop(time);
		// The place where the DAW went back to, already announced
		if (pendingLocate) clock.locate(pendingLocate.position, time);
		pendingLocate = null;
		chaser?.stop();
	}
	stopTimer();
	requestPublish();
}

let timer: ReturnType<typeof setInterval> | undefined;

function startTimer(): void {
	timer ??= setInterval(() => update(performance.now()), UPDATE_INTERVAL);
}

function stopTimer(): void {
	clearInterval(timer);
	timer = undefined;
}

/**
 * Called by the timer and by MIDI messages: a hidden tab has its timers slowed down to one per
 * second, its messages not (picture in picture, DAW in front of the browser).
 */
function update(now: number): void {
	if (!clock.running || now - lastUpdate < UPDATE_INTERVAL / 2) return;
	lastUpdate = now;
	if (modeIsMTC && alternativeStartStop && now - lastQuarterFrame > MTC_TIMEOUT) {
		stop(lastQuarterFrame);
		return;
	}
	if (pendingLocate && now - pendingLocate.time > FULL_FRAME_WAIT) {
		const { position, time } = pendingLocate;
		pendingLocate = null;
		locate(position + (now - time) / 1000, now);
	}
	chaser?.update();
}

// --- MIDI messages ---------------------------------------------------------------------------

function onTimecodePort(data: Uint8Array, time: number): void {
	switch (data[0]) {
		case 0xf1: {
			const frames = quarterFrames.push(data[1]);
			lastQuarterFrame = time;
			if (frames === null) return;
			rate = quarterFrames.rate;
			rateIsKnown = true;
			const position = framesToSeconds(frames, rate);
			if (clock.running) {
				pendingLocate = null;
				if (lead === null) {
					const advance = position - clock.at(time);
					// Up to a frame it's only the rounding of the full frame message.
					const rounding = framesToSeconds(1, rate) + 0.003;
					lead = advance > rounding && advance < MAX_LEAD ? advance : 0;
				}
				clock.observe(position - lead, time);
				update(performance.now());
			} else if (alternativeStartStop) {
				lead = 0;
				clock.locate(position, time);
				start(time);
			}
			return;
		}
		case 0xf0: {
			// FL Studio and others without transport messages are followed by quarter frames only.
			if (alternativeStartStop) return;
			const timecode = parseFullFrame(data);
			if (!timecode) return;
			// Some senders leave the rate at 0 (24 fps): believe the quarter frames, if any.
			if (timecode.rate === 0 && rateIsKnown) timecode.rate = rate;
			rate = timecode.rate;
			quarterFrames.reset();
			const position = framesToSeconds(timecodeToFrames(timecode), rate);
			if (clock.running) {
				// A jump, the end of a loop, or the return after a Stop still to come: the quarter
				// frames that follow, or the Stop, will tell.
				pendingLocate = { position, time };
				clock.unlock();
			} else {
				locate(position, time);
			}
			return;
		}
		default:
			onTransport(data[0], time);
	}
}

function onClockPort(data: Uint8Array, time: number): void {
	switch (data[0]) {
		case 0xf8:
			onClock(time);
			return;
		case 0xf2:
			if (modeIsMTC) return;
			spp = data[1] | (data[2] << 7);
			sppSinceStop = true;
			sppTime = time;
			locate(sppToSeconds(spp, bpm()), time);
			if (clock.running && tempo.locked) spp = null;
			return;
		default:
			if (!modeIsMTC) onTransport(data[0], time);
	}
}

function onTransport(status: number, time: number): void {
	if (status === 0xfa || status === 0xfb) {
		quarterFrames.reset();
		lastQuarterFrame = time;
		lead = null;
	}
	if (status === 0xfa) {
		if (!modeIsMTC) {
			// Start means "from the beginning", but some DAWs send the position and then Start.
			if (!sppSinceStop) {
				spp = 0;
				clock.locate(0, time);
			}
			waitingFirstClock = true;
			sppTime = time;
		}
		start(time);
	} else if (status === 0xfb) {
		if (!modeIsMTC) {
			waitingFirstClock = true;
			sppTime = time;
		}
		start(time);
	} else if (status === 0xfc) {
		stop(time);
	}
}

function onClock(time: number): void {
	const tempoChanged = tempo.push(time);
	if (!modeIsMTC) {
		if (waitingFirstClock) {
			// The song starts with the first clock after Start, not with Start itself.
			waitingFirstClock = false;
			if (clock.running && time - sppTime < 100) {
				clock.locate(clock.at(sppTime), time);
				sppTime = time;
			}
		}
		if (tempoChanged && spp !== null) relocateFromSpp(time);
		update(performance.now());
	}
	if (tempoChanged) requestPublish();
}

/** The same Song Position Pointer is another time at another tempo. */
function relocateFromSpp(time: number): void {
	if (spp === null) return;
	const elapsed = clock.running ? (time - sppTime) / 1000 : 0;
	locate(sppToSeconds(spp, bpm()) + elapsed, time);
	if (clock.running && tempo.locked) spp = null;
}

// --- Interface -------------------------------------------------------------------------------

/** Digits changing faster than this (ms) can't be read, and each change is a layout. */
const PUBLISH_INTERVAL = 32;
let publishRequest = 0;
let lastPublish = 0;

/** Updates the widgets at the pace of the screen, however many messages arrive. */
function requestPublish(): void {
	publishRequest ||= requestAnimationFrame(publish);
}

function publish(now: number): void {
	publishRequest = 0;
	if (clock.running) {
		requestPublish();
		if (now - lastPublish < PUBLISH_INTERVAL) return;
	}
	lastPublish = now;
	const position = Math.max(0, clock.at(now));
	const milliseconds = Math.floor((position % 1) * 1000);
	if (modeIsMTC) {
		// The small addition keeps 1/25 s * 25 from becoming frame 0.999…
		const elapsedFrames = Math.floor(secondsToFrames(position, rate) + 1e-6);
		mtcData.set({
			...framesToTimecode(elapsedFrames, rate),
			milliseconds,
			frameRate: rateIsKnown || hasPosition ? MTC_RATES[rate] : 0,
			elapsedFrames,
			position
		});
	}
	if (!modeIsMTC || get(sppData).bpm !== tempo.bpm) {
		sppData.set({
			bpm: tempo.bpm,
			hours: Math.floor(position / 3600),
			minutes: Math.floor(position / 60) % 60,
			seconds: Math.floor(position) % 60,
			milliseconds
		});
	}
}

/** Connects the player. Returns the function that disconnects it. */
export function attachVideo(video: HTMLVideoElement): () => void {
	const instance = new VideoChaser(video, target, () => alwaysSync && hasPosition);
	chaser = instance;
	if (clock.running) instance.start();
	return () => {
		instance.destroy();
		if (chaser === instance) chaser = null;
	};
}

// --- Ports and settings ----------------------------------------------------------------------

function connectPorts(): void {
	const ports = new Map<string, MidiHandler>();
	const clockPort = get(selectedMidiInputSPP);
	const timecodePort = get(selectedMidiInputMTC);
	if (clockPort && clockPort !== DISABLED) ports.set(clockPort, onClockPort);
	if (modeIsMTC && timecodePort && timecodePort !== DISABLED) {
		const both = timecodePort === clockPort;
		ports.set(
			timecodePort,
			both
				? (data, time) => {
						onClockPort(data, time);
						if (data[0] !== 0xf8) onTimecodePort(data, time);
					}
				: onTimecodePort
		);
	}
	listen(ports);
}

function showPorts(names: string[]): void {
	if (names.length === 0) {
		midiInputs.set([{ name: 'NO MIDI INPUT AVAILABLE', value: '' }]);
		return;
	}
	// Only the first time: a device plugged in later must not undo the choice of the user.
	if (!get(selectedMidiInputMTC)) {
		selectedMidiInputMTC.set(names.includes(DEFAULT_PORT) ? DEFAULT_PORT : DISABLED);
	}
	if (!get(selectedMidiInputSPP)) selectedMidiInputSPP.set(DISABLED);

	const missing = new Set([get(selectedMidiInputMTC), get(selectedMidiInputSPP)]);
	for (const name of [DISABLED, ...names]) missing.delete(name);
	midiInputs.set([
		{ name: DISABLED, value: DISABLED },
		...names.map((name) => ({ name, value: name })),
		// Kept in the list, so it's used again as soon as it comes back.
		...[...missing].map((name) => ({ name: `${name} (not connected)`, value: name }))
	]);
}

/** Starts everything. Browser only. Returns the function that stops it. */
export function startSync(): () => void {
	let names: string[] = [];
	const unsubscribe = [
		syncModeIsMTC.subscribe((value) => {
			if (value !== modeIsMTC) stop(performance.now());
			modeIsMTC = value;
			connectPorts();
			requestPublish();
		}),
		selectedMidiInputMTC.subscribe(() => {
			if (modeIsMTC) stop(performance.now());
			quarterFrames.reset();
			connectPorts();
			if (names.length) showPorts(names);
		}),
		selectedMidiInputSPP.subscribe(() => {
			if (!modeIsMTC) stop(performance.now());
			tempo.reset();
			tempo.bpm = 0;
			connectPorts();
			if (names.length) showPorts(names);
		}),
		alternativeMTCStartStop.subscribe((value) => (alternativeStartStop = value)),
		videoAlwaysSync.subscribe((value) => (alwaysSync = value)),
		videoOffsetMinutes.subscribe(updateOffset),
		videoOffsetSeconds.subscribe(updateOffset)
	];

	if (isMidiSupported()) {
		openMidi((available) => {
			names = available;
			showPorts(names);
		}).catch((error) => {
			console.error('MIDI access failed:', error);
			midiInputs.set([{ name: 'MIDI ACCESS NOT GRANTED', value: '' }]);
		});
	} else {
		midiInputs.set([{ name: 'BROWSER WITHOUT WEB MIDI', value: '' }]);
	}

	return () => {
		unsubscribe.forEach((end) => end());
		stop(performance.now());
		cancelAnimationFrame(publishRequest);
		publishRequest = 0;
		closeMidi();
	};
}

function updateOffset(): void {
	// An empty number input gives null.
	offset = (get(videoOffsetSeconds) || 0) + (get(videoOffsetMinutes) || 0) * 60;
	if (hasPosition) chaser?.locate();
}
