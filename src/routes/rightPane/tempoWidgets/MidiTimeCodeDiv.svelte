<script lang="ts">
	import { mtcData } from '#lib/stores.js';

	const pad = (value: number) => String(value).padStart(2, '0');
</script>

<div class="px-4">
	<!-- <h3 class="mb-2 font-extrabold">Midi Timecode</h3> -->
	<!-- Seven equal columns, but the last one never narrower than "29.97" -->
	<div class="grid grid-cols-[repeat(6,minmax(0,1fr))_minmax(max-content,1fr)] gap-1">
		<div class="text-center font-mono font-light text-primary-500">H</div>
		<div class="text-center font-mono font-light text-primary-500">M</div>
		<div class="text-center font-mono font-light text-primary-500">S</div>
		<div class="col-span-2 text-center font-mono font-light text-primary-500"></div>
		<div class="text-center font-mono font-light text-primary-500">FR</div>
		<div class="text-center font-mono font-light text-primary-500">FPS</div>

		<div class="text-center font-mono lg:text-2xl">
			{pad($mtcData.hours)}
		</div>
		<div class="text-center font-mono lg:text-2xl">
			{pad($mtcData.minutes)}
		</div>
		<div class="text-center font-mono lg:text-2xl">
			{pad($mtcData.seconds)}
		</div>
		<div class="col-span-2 text-center font-mono lg:text-2xl"></div>
		<div class="text-center font-mono lg:text-2xl">
			{pad($mtcData.frames)}
		</div>
		<div class="text-center font-mono lg:text-2xl" title={$mtcData.format}>
			{$mtcData.frameRate}
		</div>
	</div>
</div>
