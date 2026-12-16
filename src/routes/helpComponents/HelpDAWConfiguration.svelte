<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import { faCircle } from '@fortawesome/free-solid-svg-icons/faCircle';
	import LightBoxCustom from '../LightBoxCustom.svelte';
	import { Accordion, AccordionItem } from '@skeletonlabs/skeleton';

	import { appName } from '#lib/stores.js';
	import { TableOfContents, tocCrawler } from '@skeletonlabs/skeleton';
</script>

<div class="space-y-8 p-8 text-justify" use:tocCrawler={{ mode: 'generate' }}>
	<h2 class="h2 mb-4" id="drawer-title">DAW Configuration</h2>
	<TableOfContents />

	<p>
		{$appName} should work with any DAW on Windows, Mac, and Linux. {$appName} requires a browser with
		WebMIDI capabilities.
	</p>

	<p class="text-left">
		Check
		<a
			href="https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API"
			target="_blank"
			class="anchor"
		>
			developer.mozilla.org
		</a> for more details.
	</p>

	<Accordion>
		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary">
				<span class="font-semibold">Bitwig Studio</span>
			</svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">Bitwig Studio</h3>
				<h4 class="h4 font-bold">MIDI Time Code (MTC)</h4>
				<p>Bitwig Studio has native support for the <i>Sync Mode: <b>MTC Timecode</b></i>.</p>
				<p>
					Go to <b>Settings</b> > <b>Synchronization</b> and look for the MIDI port that you want to
					use for sending messages to <b>{$appName}</b>. Once you have found it, enable these
					options:
				</p>
				<ul class="list-inside space-y-2">
					<li>
						<span class="inline-block min-w-20"><kbd class="kbd">🕑</kbd></span>Enable the button
						<b>MIDI Clock</b>
					</li>
					<li>
						<span class="inline-block min-w-20"><kbd class="kbd">▶️</kbd></span>Enable the button
						<b>MIDI Clock Start/Stop messages</b>
					</li>
					<li>
						<span class="inline-block min-w-20"><kbd class="kbd">MTC</kbd></span>Enable the button
						<b>MTC (MIDI Time Code)</b>
					</li>
				</ul>
				<p>
					Set the MTC Rate according to the framerate of your video. If your video is 60 fps or 120
					fps, set it to 30. If your video is 50 fps, set it to 25. If your video is 29.97 fps, set
					it to 29: {$appName} recognizes it after a moment of playback, or choose
					<b>29.97 (Bitwig 29 FPS)</b> in <b>MTC Frame Rate</b> to have it right from the start.
				</p>

				<LightBoxCustom imgSrc="./Bitwig-Help-MTC.png" imgAlt="Bitwig Studio MTC Mode" />
				<p>
					If you also want to see the BPM Widget, you need to enable the optional SPP/Clock Port.
				</p>
				<LightBoxCustom
					imgSrc="./Bitwig-Help-MTC-Port-2.png"
					imgAlt="Bitwig Studio MTC Mode - Port 2 - Optional"
				/>

				<h4 class="h4 font-bold">Song Position Pointer (SPP)</h4>
				<div class="blockquote space-y-2">
					<p><strong class="text-warning-600-300-token">NOT RECOMMENDED:</strong></p>
					<p>
						Don't use SPP Mode with Bitwig Studio: use MTC, which is always superior. In SPP Mode,
						Bitwig Studio doesn't always signal the loops, so the video can go on while the song
						repeats.
					</p>
				</div>
				<p>
					If you really need it, enable <b>MIDI Clock</b>, <b>MIDI Clock Start/Stop messages</b> and
					<b>SPP</b> on the port: without <b>SPP</b>, the video always starts from 0.
				</p>

				<LightBoxCustom imgSrc="./Bitwig-Help-SPP.png" imgAlt="Bitwig Studio SPP Mode" />
			</svelte:fragment>
		</AccordionItem>

		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary"><span class="font-semibold">FL Studio</span></svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">FL Studio</h3>
				<h4 class="h4 font-bold">MIDI Time Code (MTC)</h4>
				<p>
					FL Studio has native support for the <i>Sync Mode: <b>MTC Timecode</b></i> but in this mode
					it doesn't send start/stop messages.
				</p>
				<p>
					Go to <b>Options</b> > <b>MIDI Settings</b> and look for the MIDI port that you want to
					use for sending messages to <b>{$appName}</b>. Once you have found it, enable these
					options:
				</p>
				<ul class="list-inside list-disc space-y-2">
					<li>Enable <b>Send Master Sync</b></li>
					<li>Set the port on 0</li>
					<li>
						From the <b>Synchronization Type</b> dropdown, select <b>MTC XX fps (non drop)</b>
					</li>
				</ul>
				<p>
					Set the MTC Rate according to the framerate of your video. If your video is 60 fps or 120
					fps, set it to 30. If your video is 50 fps, set it to 25.
				</p>
				<p>
					In {$appName} you also <b>need</b> to enable the option <i>Alternative Start/Stop</i>.
				</p>

				<LightBoxCustom imgSrc="./FLStudio-Help-MTC.png" imgAlt="FL Studio - MTC Mode" />
			</svelte:fragment>
		</AccordionItem>

		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary">
				<span class="font-semibold">Reason Studio</span>
			</svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">Reason Studio</h3>
				<h4 class="h4 font-bold">Song Position Pointer (SPP Mode)</h4>
				<p>Reason Studio doesn't send MTC: in {$appName}, set <b>Sync Mode</b> to <b>SPP</b>.</p>
				<p>
					Go to <b>Settings</b> > <b>Sync</b> (<b>Preferences</b> > <b>Sync</b> in Reason 12). In
					the section <b>MIDI Clock Sync Out</b>:
				</p>
				<ul class="list-inside list-disc space-y-2">
					<li>
						Select the MIDI port for <b>{$appName}</b> as <b>Sync Output Port</b>
					</li>
					<li>Enable <b>Send MIDI Clock while Sequencer is Stopped</b></li>
					<li>Enable <b>Send Song Position Pointer</b></li>
					<li>Enable <b>Send Stop/Continue when Repositioning</b></li>
				</ul>

				<LightBoxCustom imgSrc="./Reason-Help-SPP.png" imgAlt="Reason Studio - SPP Mode" />

				<p>
					Then enable <b>Send Clock</b> in the Transport Panel, or in the <b>Options</b> menu: without
					it, Reason sends nothing.
				</p>

				<LightBoxCustom
					imgSrc="./Reason-Help-SPP-Send-Clock.png"
					imgAlt="Reason Studio - Send Clock in the Transport Panel"
				/>

				<div class="blockquote space-y-2">
					<p><strong class="text-warning-600-300-token">NOTE:</strong></p>
					<p>
						Loops are followed. If you use <b>Rewind</b> or <b>Fast Forward</b> during playback, the video
						can be up to a 16th note late, because Reason rounds the position that it sends: stop and
						play again to realign it.
					</p>
				</div>
			</svelte:fragment>
		</AccordionItem>

		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary">
				<span class="font-semibold">NI Maschine 2</span>
			</svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">NI Maschine 2</h3>
				<h4 class="h4 font-bold">Song Position Pointer (SPP Mode)</h4>

				<LightBoxCustom imgSrc="./Maschine-Help-SPP.png" imgAlt="NI Maschine 2 - SPP Mode" />
			</svelte:fragment>
		</AccordionItem>

		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary">
				<span class="font-semibold">Tracktion Waveform</span>
			</svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">Tracktion Waveform</h3>
				<h4 class="h4 font-bold">MIDI Time Code (MTC)</h4>

				<LightBoxCustom imgSrc="./Waveform-Help-MTC.png" imgAlt="Tracktion Waveform - MTC Mode" />
				<LightBoxCustom
					imgSrc="./Waveform-Help-MTC-Port-2.png"
					imgAlt="Tracktion Waveform - MTC Mode - Port 2 (Optional)"
				/>
				<p>
					In {$appName} you also <b>need</b> to enable the option <i>Alternative Start/Stop</i>.
				</p>
			</svelte:fragment>
		</AccordionItem>

		<AccordionItem
			class="border-surface-300-600-token border-b"
			hover="hover:bg-surface-500 hover:text-primary-500"
		>
			<svelte:fragment slot="lead">
				<Icon icon={faCircle} class="w-4 text-center" />
			</svelte:fragment>
			<svelte:fragment slot="summary">
				<span class="font-semibold">Ableton Live</span>
			</svelte:fragment>
			<svelte:fragment slot="content">
				<h3 class="h3 font-bold">Ableton Live</h3>
				<h4 class="h4 font-bold">MIDI Time Code (MTC)</h4>
				<p>
					MTC Mode is available only when using Ableton Live with a specific MAX Plugin, therefore
					requires an Ableton Live <b>Suite</b> license.
				</p>
				<p>
					Download <b>LiveMTC</b> from
					<a href="https://www.showsync.com/tools" target="_blank" class="anchor">
						https://www.showsync.com/tools
					</a>. Instructions on installation and use are on the same page.
				</p>

				<h4 class="h4 font-bold">Song Position Pointer (SPP Mode)</h4>
				<p>SPP Mode is available in all Ableton Live versions.</p>
				<p>In the desired <b>output</b> port, set those options:</p>
				<ul class="list-inside list-disc">
					<li>Enable <b>Track</b> checkbox</li>
					<li>Enable <b>Sync</b> checkbox</li>
					<li>Set <b>Midi Clock Type</b> to <b>Song</b></li>
					<li>Set <b>Hardware Resync</b> to <b>Stop and Start</b></li>
				</ul>

				<LightBoxCustom imgSrc="./Ableton-Help-SPP.png" imgAlt="Ableton Live - SPP Mode" />
			</svelte:fragment>
		</AccordionItem>
	</Accordion>
</div>
