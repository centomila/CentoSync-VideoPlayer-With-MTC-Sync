import { readable, writable } from 'svelte/store';
import type { Timecode } from './sync/timecode.js';

// View
export const mediaInfoView = writable(false);
export const themes = [
	'cento-minimal',
	'cento-bitwig',
	'skeleton',
	'modern',
	'rocket',
	'seafoam',
	'vintage',
	'sahara',
	'hamlindigo',
	'gold-nouveau',
	'crimson'
];
export const theme = writable('cento-minimal');
export const sidebarIsVisible = writable(true);

export const appName = readable('CentoSync');
export const appVersion = readable(__APP_VERSION__);

interface MidiInput {
	name: string;
	value: string;
}

export const midiInputs = writable<MidiInput[]>([]);
/** Name of the port, 'DISABLED', or empty until the ports are known. */
export const selectedMidiInputMTC = writable('');
export const selectedMidiInputSPP = writable('');

// Position of the DAW, written by sync/engine.ts
export interface MTCData extends Timecode {
	milliseconds: number;
	/** Frames per second, 0 if unknown */
	frameRate: number;
	/** Name in sync/frameRate.ts, empty if unknown */
	format: string;
	elapsedFrames: number;
	/** Seconds */
	position: number;
}

export interface SPPData {
	bpm: number;
	hours: number;
	minutes: number;
	seconds: number;
	milliseconds: number;
}

export const sppData = writable<SPPData>({
	bpm: 0,
	hours: 0,
	minutes: 0,
	seconds: 0,
	milliseconds: 0
});

export const mtcData = writable<MTCData>({
	hours: 0,
	minutes: 0,
	seconds: 0,
	milliseconds: 0,
	frames: 0,
	frameRate: 0,
	format: '',
	elapsedFrames: 0,
	position: 0
});

export const videoFile = writable<File | null>(null);

// Widgets
export const trackPositionComponent = writable(true);
export const midiTimecodeComponent = writable(true);
export const elapsedFramesComponent = writable(true);
export const bpmComponent = writable(false);

// Sync settings
export const syncModeIsMTC = writable(true);
/** null when the number input is empty */
export const videoOffsetSeconds = writable<number | null>(0);
export const videoOffsetMinutes = writable<number | null>(0);
export const videoAlwaysSync = writable(true);
/** 'auto', or the name of a format in sync/frameRate.ts */
export const mtcFrameRate = writable('auto');
export const alternativeMTCStartStop = writable(false);
