import { Daw } from './daw.js';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const timecode = element<HTMLSelectElement>('timecode');
const clock = element<HTMLSelectElement>('clock');
const rate = element<HTMLSelectElement>('rate');
const bpm = element<HTMLInputElement>('bpm');
const lead = element<HTMLInputElement>('lead');
const transport = element<HTMLInputElement>('transport');
const locate = element<HTMLInputElement>('locate');

const access = await navigator.requestMIDIAccess({ sysex: true });
for (const select of [timecode, clock]) {
	select.add(new Option('None', ''));
	access.outputs.forEach((port) => select.add(new Option(port.name ?? port.id, port.id)));
}

let daw: Daw;
function connect() {
	daw?.dispose();
	const port = (select: HTMLSelectElement) => {
		const output = access.outputs.get(select.value);
		return output ? { send: (data: number[], time?: number) => output.send(data, time) } : null;
	};
	daw = new Daw(port(timecode), port(clock), {
		rate: Number(rate.value.split('|')[0]),
		format: rate.value.split('|')[1],
		lead: Number(lead.value) || 0,
		bpm: Number(bpm.value) || 120,
		transportMessages: transport.checked
	});
	daw.locate(Number(locate.value) || 0);
}
connect();

for (const input of [timecode, clock, rate, bpm, lead, transport]) input.onchange = connect;
locate.onchange = () => daw.locate(Number(locate.value) || 0);
element('play').onclick = () => daw.play();
element('stop').onclick = () => daw.stop();

const position = element('position');
function show(now: number) {
	position.textContent = daw.at(now).toFixed(3);
	requestAnimationFrame(show);
}
requestAnimationFrame(show);
