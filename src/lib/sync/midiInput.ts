// Web MIDI ports. The native API is used directly: its messages carry the time of the driver.

export type MidiHandler = (data: Uint8Array, time: number) => void;

let access: MIDIAccess | null = null;
const handlers = new Map<string, MidiHandler>();

export function isMidiSupported(): boolean {
	return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
}

/** Asks for MIDI access. `onChange` gets the port names now, and when a device comes or goes. */
export async function openMidi(onChange: (names: string[]) => void): Promise<void> {
	access = await navigator.requestMIDIAccess({ sysex: true });
	let known: string | null = null;
	const update = () => {
		// Opening or closing a port is reported too: only plugging and unplugging matters.
		const names = inputNames();
		if (names.join('\n') === known) return;
		known = names.join('\n');
		connect();
		// Devices of the same model can have the same name: the choice is one, and all are heard
		onChange([...new Set(names)]);
	};
	access.onstatechange = update;
	update();
}

export function closeMidi(): void {
	handlers.clear();
	connect();
	if (access) access.onstatechange = null;
	access = null;
}

/** Listens to these ports, by name, and to no other. */
export function listen(ports: Map<string, MidiHandler>): void {
	handlers.clear();
	for (const [name, handler] of ports) handlers.set(name, handler);
	connect();
}

function inputNames(): string[] {
	const names: string[] = [];
	access?.inputs.forEach((input) => {
		if (input.state === 'connected') names.push(input.name ?? input.id);
	});
	return names;
}

function connect(): void {
	access?.inputs.forEach((input) => {
		const handler = handlers.get(input.name ?? input.id);
		if (handler) {
			input.onmidimessage = (event) => {
				if (event.data) handler(event.data, event.timeStamp);
			};
		} else if (input.onmidimessage) {
			input.onmidimessage = null;
			// On Windows an open port may be unavailable to other programs.
			void input.close();
		}
	});
}
