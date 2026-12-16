import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import type { Daw, DawOptions } from '../tools/midi-sender/daw.js';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
export const CLIP = path('./fixtures/clip.webm');
export const PORT = 'loopMIDI Port';
export const PORT_2 = 'loopMIDI Port 2';

declare global {
	interface Window {
		DawModule: { Daw: typeof Daw };
		daw: Daw;
		video: HTMLVideoElement;
		/** Shown frame minus DAW position, in ms, for each painted frame */
		errors: number[];
		seeks: number;
	}
}

let script: Promise<string> | undefined;

/** The DAW of tools/midi-sender, as a script for the page. */
function dawScript(): Promise<string> {
	script ??= build({
		configFile: false,
		logLevel: 'error',
		build: {
			write: false,
			lib: { entry: path('../tools/midi-sender/daw.ts'), formats: ['iife'], name: 'DawModule' }
		}
	}).then((result) => {
		const [{ output }] = result as unknown as { output: { code: string }[] }[];
		return `${output[0].code};window.DawModule = DawModule;`;
	});
	return script;
}

/** Replaces Web MIDI with two virtual cables. Messages arrive late and jittered, as real ones. */
function fakeMidi(names: string[]) {
	const inputs = new Map();
	const outputs = new Map();
	for (const name of names) {
		const input = {
			name,
			id: name,
			type: 'input',
			state: 'connected',
			onmidimessage: null as ((event: unknown) => void) | null,
			close: async () => {}
		};
		inputs.set(name, input);
		outputs.set(name, {
			name,
			id: name,
			send(data: number[], time = performance.now()) {
				setTimeout(
					() => {
						const timeStamp = Math.max(time, 0) + Math.random();
						input.onmidimessage?.({ data: new Uint8Array(data), timeStamp });
					},
					Math.max(0, time - performance.now())
				);
			}
		});
	}
	const access = { inputs, outputs, onstatechange: null as (() => void) | null };
	Object.assign(window, { midi: access });
	navigator.requestMIDIAccess = async () => access as unknown as MIDIAccess;
}

export async function openApp(page: Page, options: Partial<DawOptions> & { clock?: boolean } = {}) {
	await page.addInitScript(fakeMidi, [PORT, PORT_2]);
	await page.addInitScript(await dawScript());
	await page.goto('/');
	await page.locator('#midi-inputs-spp').waitFor();
	await connectDaw(page, options);
}

export async function connectDaw(
	page: Page,
	{ clock = false, ...options }: Partial<DawOptions> & { clock?: boolean } = {}
) {
	await page.evaluate(
		async ({ clock, options, port, port2 }) => {
			const { outputs } = await navigator.requestMIDIAccess({ sysex: true });
			const output = (name: string) => {
				for (const item of outputs.values()) if (item.name === name) return item;
				return null;
			};
			window.daw = new window.DawModule.Daw(output(port), clock ? output(port2) : null, {
				rate: 3,
				bpm: 120,
				transportMessages: true,
				...options
			});
		},
		{ clock, options, port: PORT, port2: PORT_2 }
	);
}

export async function loadClip(page: Page) {
	await page.locator('input[type=file]').first().setInputFiles(CLIP);
	await page.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2);
	await page.evaluate(() => {
		const video = (window.video = document.querySelector('video')!);
		window.errors = [];
		window.seeks = 0;
		video.addEventListener('seeking', () => window.seeks++);
		const measure: VideoFrameRequestCallback = (_, frame) => {
			const position = window.daw.at(frame.expectedDisplayTime);
			if (window.daw.playing) window.errors.push((frame.mediaTime - position) * 1000);
			video.requestVideoFrameCallback(measure);
		};
		video.requestVideoFrameCallback(measure);
	});
}

/** Plays for a while and returns how far from the DAW the frames were, once settled. */
export async function measure(page: Page, settle: number, time: number, offset = 0) {
	await page.waitForTimeout(settle);
	await page.evaluate(() => ((window.errors = []), (window.seeks = 0)));
	await page.waitForTimeout(time);
	return page.evaluate((offset) => {
		const errors = window.errors.map((error) => error - offset).sort((a, b) => a - b);
		const at = (part: number) => errors[Math.floor((errors.length - 1) * part)];
		return {
			frames: errors.length,
			median: at(0.5),
			p5: at(0.05),
			p95: at(0.95),
			seeks: window.seeks
		};
	}, offset);
}
