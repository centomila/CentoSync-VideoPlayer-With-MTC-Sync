// Connects MIDI, the master clock, the video and the stores shown by the interface.
import { get } from 'svelte/store';
import {
	alternativeMTCStartStop,
	midiInputs,
	mtcData,
	mtcFrameRate,
	selectedMidiInputMTC,
	selectedMidiInputSPP,
	sppData,
	syncModeIsMTC,
	videoAlwaysSync,
	videoOffsetMinutes,
	videoOffsetSeconds
} from '#lib/stores.js';
import { findFormat, FormatDetector, STANDARD_FORMATS, type FrameFormat } from './frameRate.js';
import { MasterClock } from './masterClock.js';
import { closeMidi, isMidiSupported, listen, openMidi, type MidiHandler } from './midiInput.js';
import { sppToSeconds, TempoEstimator } from './tempo.js';
import {
	framesToTimecode,
	parseFullFrame,
	QuarterFrameDecoder,
	timecodeToFrames,
	type MtcTimecode
} from './timecode.js';
import { VideoChaser } from './videoChaser.js';

const DEFAULT_PORT = 'loopMIDI Port';
export const DISABLED = 'DISABLED';
/** Without quarter frames for this long (ms), the DAW has stopped ("Alternative Start/Stop"). */
const MTC_TIMEOUT = 150;
const UPDATE_INTERVAL = 25;
/**
 * Bitwig sends timecode as it computes it, and Start, Stop and clock when the audio is heard: later
 * by the latency of the project (53 and 158 ms seen). Start is the reference, and the advance of the
 * timecode is removed. More than this (s) isn't latency.
 */
const MAX_LEAD = 1;
/** For the same reason a full frame can belong to a Stop that arrives within this time (ms). */
const FULL_FRAME_WAIT = 200;
/** Quarter frames farther apart than this (ms) belong to different playbacks. */
const QUARTER_FRAME_GAP = 100;
const DEFAULT_BPM = 120;
/** The DAW sent timecode or clock, then nothing for this long (ms): closed, unplugged, crashed. */
const SILENCE = 2000;
/**
 * Timecode advancing for this long (ms) without a Start: the playback began before we listened. It's
 * longer than any lead, that is timecode on its way to a Start.
 */
const JOIN_TIME = MAX_LEAD * 1000 + 500;
/** Timecode still on its way when Stop arrives (ms), with "Alternative Start/Stop". */
const STOP_TAIL = 200;
/** Stop and Start closer than this (ms) are a jump or a loop: the song never stopped. */
const JUMP_TIME = 10;

const clock = new MasterClock();
const quarterFrames = new QuarterFrameDecoder();
const detector = new FormatDetector();
const tempo = new TempoEstimator();

let chaser: VideoChaser | null = null;
/** Settings read for every message, kept out of the stores. */
let modeIsMTC = true;
let alternativeStartStop = false;
let alwaysSync = true;
let offset = 0;

/** Chosen by the user, null = detected. */
let chosenFormat: FrameFormat | null = null;
let format = STANDARD_FORMATS[3];
/** Last rate code in the quarter frames */
let rate: number | null = null;
/** False until the DAW said something: then there is no position to impose on the video. */
let hasPosition = false;
let lastQuarterFrame = 0;
/** When the quarter frames of this playback began, and how long (s) before Start that was. */
let firstQuarterFrame = 0;
let early = 0;
/** Advance of the timecode on the transport messages (s), null until measured after a Start. */
let lead: number | null = 0;
/** The last one measured: it belongs to the project, so it's good also for the next time */
let knownLead = 0;
/** Last message (ms) that only a DAW that plays sends, 0 if none in this playback */
let lastSign = 0;
let lastStop = -Infinity;
/** First timecode of a sequence received while stopped */
let joining: { position: number; time: number } | null = null;
/** Last full frame, until quarter frames say more */
let lastFullFrame: MtcTimecode | null = null;
/** The DAW already jumped, while its Start was still on its way */
let jumpedBeforeStart = false;
/** Where and when this playback started, to read it again if the format turns out to be another */
let origin: { timecode: MtcTimecode; time: number } | null = null;
/** Full frame received during playback, waiting to know what it means. */
let pendingLocate: { position: number; time: number } | null = null;
let lastUpdate = 0;

/** Last Song Position Pointer, while the position is still derived from it. */
let spp: number | null = null;
let sppSinceStop = false;
let sppTime = 0;
let waitingFirstClock = false;

const bpm = () => tempo.bpm || DEFAULT_BPM;
/** `near`: expected position in seconds, if any. */
const toSeconds = (timecode: MtcTimecode, elapsed = 0, near = 0) =>
	(timecodeToFrames(timecode, format, near * format.fps - elapsed) + elapsed) / format.fps;
/** With real seconds, a frame that began in the previous second is known to be past the change. */
const fullFramePosition = (timecode: MtcTimecode) => {
	const { hours, minutes, seconds } = timecode;
	const position = toSeconds(timecode);
	return format.realSeconds ? Math.max(position, (hours * 60 + minutes) * 60 + seconds) : position;
};
const target = () => clock.at(performance.now()) + offset;

/**
 * The position at Start was wrong or missing: the quarter frames began with the playback, so they tell
 * the lead, up to the 2 frames that some DAWs wait for.
 */
function leadFromEarly(): number {
	if (early > MAX_LEAD) return 0;
	const known = knownLead > early - 0.01 && knownLead < early + 2 / format.fps + 0.01;
	return known ? knownLead : early;
}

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
	lastSign = 0;
	joining = null;
	chaser?.start();
	startTimer();
	requestPublish();
}

function stop(time: number): void {
	sppSinceStop = false;
	spp = null;
	waitingFirstClock = false;
	joining = null;
	// What comes next is another playback, also if it comes at once
	quarterFrames.reset();
	detector.interrupt();
	lastQuarterFrame = -Infinity;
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
	if (lastSign && now - lastSign > SILENCE) {
		stop(lastSign);
		return;
	}
	if (pendingLocate && now - pendingLocate.time > FULL_FRAME_WAIT + (lead ?? 0) * 1000) {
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
			quarterFrames.push(data[1]);
			if (time - lastQuarterFrame > QUARTER_FRAME_GAP) firstQuarterFrame = time;
			lastQuarterFrame = time;
			if (!quarterFrames.inSequence) {
				detector.interrupt();
				joining = null;
			}
			if (alternativeStartStop && quarterFrames.reversed > 3 && clock.running) {
				stop(time);
				return;
			}
			const { timecode } = quarterFrames;
			if (!timecode) return;
			rate = timecode.rate;
			detector.quarterFrame(time, rate);
			if (quarterFrames.complete) detector.timecode(timecode);
			updateFormat(rate, time);
			// Before Start it still tells where the playback will begin
			if (clock.running) lastFullFrame = null;
			const position = toSeconds(timecode, quarterFrames.elapsed, clock.at(time));
			if (clock.running) {
				pendingLocate = null;
				lastSign = time;
				// Not followed until it's known what it is: the clock goes on by itself meanwhile
				if (!chosenFormat && detector.undecided) {
					update(performance.now());
					return;
				}
				if (lead === null) {
					const advance = position - clock.at(time);
					// Up to a frame it's only the rounding of the full frame message. Without one, the
					// position may be old: then the lead can't be more than the time the quarter frames
					// arrived before Start (they begin within 2 frames).
					const rounding = 1 / format.fps + 0.003;
					const limit = origin ? MAX_LEAD : Math.min(MAX_LEAD, early + 2 / format.fps + 0.01);
					if (Math.abs(advance) <= rounding) lead = 0;
					else if (advance > 0 && advance < limit) lead = advance;
					else lead = leadFromEarly();
					knownLead = lead;
				}
				clock.observe(position - lead, time);
				update(performance.now());
			} else if (alternativeStartStop) {
				if (time - lastStop < STOP_TAIL) return;
				lead = 0;
				clock.locate(position, time);
				start(time);
			} else if (!joining) {
				joining = { position, time };
			} else if (time - joining.time > JOIN_TIME) {
				const played = position - joining.position - (time - joining.time) / 1000;
				joining = null;
				if (Math.abs(played) > 0.1) return;
				lead = knownLead;
				clock.locate(position - lead, time);
				start(time);
			}
			return;
		}
		case 0xf0: {
			// FL Studio and others without transport messages are followed by quarter frames only.
			if (alternativeStartStop && clock.running) return;
			const timecode = parseFullFrame(data);
			if (!timecode) return;
			// Some senders leave the rate at 0 (24 fps): believe the quarter frames, if any.
			if (timecode.rate === 0 && rate !== null) timecode.rate = rate;
			quarterFrames.reset();
			detector.interrupt();
			detector.timecode(timecode);
			origin = null;
			lastFullFrame = timecode;
			updateFormat(timecode.rate, time);
			jumpedBeforeStart = !clock.running && time - lastQuarterFrame < QUARTER_FRAME_GAP;
			const position = fullFramePosition(timecode);
			if (clock.running) {
				// A jump, the end of a loop, or the return after a Stop still to come: the quarter
				// frames that follow, or the Stop, will tell.
				lead ??= knownLead;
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

/** The meaning of the frame numbers became clearer, or the DAW changed its rate. */
function updateFormat(code: number, time: number): void {
	const next = chosenFormat ?? detector.format(code);
	if (next === format) return;
	format = next;
	// The same numbers are now another position: not jitter, also if it's close.
	if (origin && clock.running) {
		clock.locate(fullFramePosition(origin.timecode) + (time - origin.time) / 1000, time);
		lead = null;
	}
	clock.unlock();
}

/** The user chose a format: what the DAW already said must be read again. */
function setFormat(name: string): void {
	const previous = format;
	chosenFormat = findFormat(name);
	format = chosenFormat ?? detector.format(rate ?? 3);
	if (format === previous || !hasPosition || !modeIsMTC) return;
	const now = performance.now();
	const frames = clock.at(now) * previous.fps;
	const whole = Math.floor(frames + 1e-6);
	const sameNumbers = timecodeToFrames(framesToTimecode(whole, previous), format, frames);
	locate((sameNumbers + Math.max(0, frames - whole)) / format.fps, now);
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
			// The tempo is already certain: from here on elapsed time is the truth, also if it changes.
			if (clock.running && tempo.settled) spp = null;
			return;
		default:
			if (!modeIsMTC) onTransport(data[0], time);
	}
}

function onTransport(status: number, time: number): void {
	if (status === 0xfa || status === 0xfb) {
		const playing = time - lastQuarterFrame < QUARTER_FRAME_GAP;
		early = playing ? (time - firstQuarterFrame) / 1000 : 0;
		lead = null;
		const { timecode } = quarterFrames;
		if (playing && jumpedBeforeStart) {
			// The position is already that of the jump: the timecode can't be compared with it
			lead = knownLead ||= Math.min(early, MAX_LEAD);
			lastFullFrame = null;
		} else if (playing && timecode && lastFullFrame && !clock.running) {
			// A lead so long that there is already a whole timecode: it can be measured at once
			const position =
				toSeconds(timecode, quarterFrames.elapsed) + (time - lastQuarterFrame) / 1000;
			const advance = position - clock.at(time);
			if (advance > 0 && advance < MAX_LEAD) knownLead = advance;
		}
		quarterFrames.reset();
		lastQuarterFrame = time;
		jumpedBeforeStart = false;
		origin = lastFullFrame && { timecode: lastFullFrame, time };
		lastFullFrame = null;
		tempo.restart();
	}
	if (status === 0xfa) {
		if (!modeIsMTC) {
			// Start means "from the beginning", but some DAWs send the position and then Start.
			if (!sppSinceStop) {
				spp = 0;
				clock.locate(0, time);
			}
			waitingFirstClock = time - lastStop > JUMP_TIME;
			sppTime = time;
		}
		start(time);
	} else if (status === 0xfb) {
		if (!modeIsMTC) {
			waitingFirstClock = time - lastStop > JUMP_TIME;
			sppTime = time;
		}
		start(time);
	} else if (status === 0xfc) {
		lastStop = time;
		stop(time);
	}
}

function onClock(time: number): void {
	const tempoChanged = tempo.push(time);
	if (!modeIsMTC) {
		if (clock.running) lastSign = time;
		if (waitingFirstClock) {
			// The song starts with the first clock after Start, not with Start itself.
			waitingFirstClock = false;
			if (clock.running && time - sppTime < 100) {
				clock.locate(clock.at(sppTime), time);
				sppTime = time;
			}
		}
		if (spp !== null) {
			// Changed while playing: what was played before was at the old tempo
			if (clock.running && tempo.changedInStream) spp = null;
			else if (tempoChanged) relocateFromSpp(time);
			else if (clock.running && tempo.settled) spp = null;
		}
		update(performance.now());
	}
	if (tempoChanged) requestPublish();
}

/** The same Song Position Pointer is another time at another tempo. */
function relocateFromSpp(time: number): void {
	if (spp === null) return;
	const elapsed = clock.running ? (time - sppTime) / 1000 : 0;
	locate(sppToSeconds(spp, bpm()) + elapsed, time);
	if (clock.running && tempo.settled) spp = null;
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
		const elapsedFrames = Math.floor(position * format.fps + 1e-6);
		mtcData.set({
			...framesToTimecode(position * format.fps + 1e-6, format),
			milliseconds,
			frameRate: hasPosition ? Math.round(format.fps * 1000) / 1000 : 0,
			format: hasPosition ? format.name : '',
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

/** `problem` is shown when there is no port. */
function showPorts(names: string[], problem: string): void {
	if (names.length) {
		// Only the first time: a device plugged in later must not undo the choice of the user.
		if (!get(selectedMidiInputMTC)) {
			selectedMidiInputMTC.set(names.includes(DEFAULT_PORT) ? DEFAULT_PORT : DISABLED);
		}
		if (!get(selectedMidiInputSPP)) selectedMidiInputSPP.set(DISABLED);
	}

	const missing = new Set([get(selectedMidiInputMTC), get(selectedMidiInputSPP)]);
	for (const name of ['', DISABLED, ...names]) missing.delete(name);
	midiInputs.set([
		...(names.length ? [] : [{ name: problem, value: '' }]),
		{ name: DISABLED, value: DISABLED },
		...names.map((name) => ({ name, value: name })),
		// Kept in the list, so it's used again as soon as it comes back.
		...[...missing].map((name) => ({ name: `${name} (not connected)`, value: name }))
	]);
}

/** Starts everything. Browser only. Returns the function that stops it. */
export function startSync(): () => void {
	let names: string[] | null = null;
	let problem = 'NO MIDI INPUT AVAILABLE';
	const show = () => names && showPorts(names, problem);
	const unavailable = (reason: string) => {
		names = [];
		problem = reason;
		show();
	};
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
			detector.reset();
			rate = null;
			connectPorts();
			show();
		}),
		selectedMidiInputSPP.subscribe(() => {
			if (!modeIsMTC) stop(performance.now());
			tempo.reset();
			tempo.bpm = 0;
			connectPorts();
			show();
		}),
		alternativeMTCStartStop.subscribe((value) => (alternativeStartStop = value)),
		mtcFrameRate.subscribe(setFormat),
		videoAlwaysSync.subscribe((value) => {
			alwaysSync = value;
			if (value && hasPosition) chaser?.locate();
		}),
		videoOffsetMinutes.subscribe(updateOffset),
		videoOffsetSeconds.subscribe(updateOffset)
	];

	if (isMidiSupported()) {
		openMidi((available) => {
			names = available;
			show();
		}).catch((error) => {
			console.error('MIDI access failed:', error);
			unavailable('MIDI ACCESS NOT GRANTED');
		});
	} else {
		unavailable('BROWSER WITHOUT WEB MIDI');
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
