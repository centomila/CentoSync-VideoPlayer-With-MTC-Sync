<script lang="ts">
	import { onMount } from 'svelte';
	import { videoFile } from '#lib/stores.js';
	import { attachVideo } from '#lib/sync/engine.js';

	type Player = ReturnType<typeof import('video.js').default>;

	const loadPlayer = () => import('video.js/dist/alt/video.core.novtt.js');

	let videoElement: HTMLVideoElement;
	let player: Player | null = null;
	let detach = () => {};

	onMount(() => {
		// Ready in the cache when the first video is chosen, without delaying the page.
		void loadPlayer();
		return () => {
			detach();
			player?.dispose();
		};
	});

	async function show(file: File, src: string, isCurrent: () => boolean) {
		const { default: videojs } = await loadPlayer();
		if (!isCurrent()) return;
		if (!player) {
			player = videojs(videoElement, {
				enableSmoothSeeking: true,
				fill: true,
				responsive: true,
				controls: true,
				muted: true,
				inactivityTimeout: 0
			});
			detach = attachVideo(videoElement);
		}
		// For a type that the browser doesn't declare (mkv, mov…) let it look inside the file.
		const type = videoElement.canPlayType(file.type) ? file.type : 'video/mp4';
		player.src({ src, type });
	}

	$effect(() => {
		if (!$videoFile) return;
		const src = URL.createObjectURL($videoFile);
		let current = true;
		void show($videoFile, src, () => current);
		return () => {
			current = false;
			URL.revokeObjectURL(src);
		};
	});
</script>

<div id="video-container" class="mx-auto my-auto w-full">
	<video bind:this={videoElement} id="my-video" class="video-js" preload="auto"></video>
</div>
