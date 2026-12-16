import { videoFile } from './stores.js';

// Browsers leave the type empty for containers they don't know, even when they can play them.
const VIDEO_EXTENSIONS = /\.(mkv|mov|m4v|mp4|webm|ogv|avi|ts|mts|m2ts|mxf|wmv|flv|mpe?g|3gp)$/i;

export function loadVideo(files: FileList | null | undefined): void {
	if (!files?.length) return; // Dialog closed, or something else than a file was dropped
	const file = files[0];
	if (files.length > 1) {
		alert('Only one file can be loaded at a time');
	} else if (!file.type.startsWith('video/') && !VIDEO_EXTENSIONS.test(file.name)) {
		alert("This isn't a video file!");
	} else {
		videoFile.set(file);
	}
}

/** Single letter shortcuts must not fire while typing, with Ctrl+L, Cmd+H…, or behind a dialog. */
export function isShortcut(event: KeyboardEvent, key: string): boolean {
	const target = event.target as HTMLElement | null;
	return (
		event.key.toLowerCase() === key &&
		!event.repeat &&
		!(event.ctrlKey || event.metaKey || event.altKey) &&
		!document.querySelector('.drawer, dialog[open]') &&
		!target?.closest?.('input:not([type=checkbox], [type=radio], [type=file]), select, textarea')
	);
}
