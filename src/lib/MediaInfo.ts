import mediaInfoFactory from 'mediainfo.js';
import type { MediaInfo } from 'mediainfo.js';
import wasmUrl from 'mediainfo.js/MediaInfoModule.wasm?url';

let instance: Promise<MediaInfo<'text'>> | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** Report about the file, as text. One file at a time: the module holds a single state. */
export function analyzeFile(file: File): Promise<string> {
	const result = queue.then(async () => {
		instance ??= mediaInfoFactory({ format: 'text', locateFile: () => wasmUrl });
		const mediaInfo = await instance.catch((error) => {
			instance = undefined; // Loading failed: try again with the next file
			throw error;
		});
		return mediaInfo.analyzeData(file.size, async (size, offset) => {
			return new Uint8Array(await file.slice(offset, offset + size).arrayBuffer());
		});
	});
	queue = result.catch(() => {});
	return result;
}
