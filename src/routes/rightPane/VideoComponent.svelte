<script lang="ts">
	import { onMount } from 'svelte';
	import { videoFile } from '#lib/stores.js';
	import { attachVideo } from '#lib/sync/engine.js';

	const loadPlayer = () => import('./player.js');

	let videoElement: HTMLVideoElement;
	let icons: Awaited<ReturnType<typeof loadPlayer>> | null = $state(null);
	let src: string | undefined = $state();
	let detach: (() => void) | null = null;

	onMount(() => {
		// Ready in the cache when the first video is chosen, without delaying the page.
		void loadPlayer();
		return () => detach?.();
	});

	$effect(() => {
		if (!$videoFile) return;
		const url = URL.createObjectURL($videoFile);
		let current = true;
		void loadPlayer().then((module) => {
			if (!current) return;
			icons = module;
			detach ??= attachVideo(videoElement);
			// The browser looks inside the file: the type it declares (often none for mkv, mov) doesn't matter.
			src = url;
		});
		return () => {
			current = false;
			URL.revokeObjectURL(url);
		};
	});

	function cannotPlay() {
		alert(
			`This browser can't play "${$videoFile?.name}": its format or codec isn't supported, or the file is damaged.`
		);
	}
</script>

{#snippet icon(svg: string)}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG strings from Video.js, not user input -->
	{@html svg}
{/snippet}

<div id="video-container" class="mx-auto my-auto w-full">
	<video-player>
		<media-container class="player">
			<!-- With a known sound and an unknown picture there is no error, only a black video -->
			<video
				bind:this={videoElement}
				id="my-video"
				{src}
				preload="auto"
				muted
				playsinline
				onerror={cannotPlay}
				onloadedmetadata={() => videoElement.videoWidth === 0 && cannotPlay()}
			></video>
			{#if icons}
				<media-gesture type="tap" action="togglePaused" pointer="mouse"></media-gesture>
				<media-gesture type="doubletap" action="toggleFullscreen" pointer="mouse"></media-gesture>
				<media-controls visibility="always">
					<media-controls-group class="player-bar" aria-label="Video controls">
						<media-play-button class="player-button">
							<span class="player-play">{@render icon(icons.playIcon)}</span>
							<span class="player-pause">{@render icon(icons.pauseIcon)}</span>
							<span class="player-restart">{@render icon(icons.restartIcon)}</span>
						</media-play-button>
						<media-mute-button class="player-button">
							<span class="player-unmuted">{@render icon(icons.volumeHighIcon)}</span>
							<span class="player-muted">{@render icon(icons.volumeOffIcon)}</span>
						</media-mute-button>
						<media-volume-slider class="player-slider player-volume" thumb-alignment="edge">
							<media-slider-track class="player-track">
								<media-slider-fill class="player-fill"></media-slider-fill>
							</media-slider-track>
							<media-slider-thumb class="player-thumb"></media-slider-thumb>
						</media-volume-slider>
						<media-time-group class="player-time">
							<media-time type="current"></media-time>
							<media-time-separator>/</media-time-separator>
							<media-time type="duration"></media-time>
						</media-time-group>
						<media-time-slider class="player-slider player-progress">
							<media-slider-track class="player-track">
								<media-slider-buffer class="player-buffer"></media-slider-buffer>
								<media-slider-fill class="player-fill"></media-slider-fill>
							</media-slider-track>
							<media-slider-thumb class="player-thumb"></media-slider-thumb>
						</media-time-slider>
						<media-pip-button class="player-button">
							<span class="player-pip-enter">{@render icon(icons.pipEnterIcon)}</span>
							<span class="player-pip-exit">{@render icon(icons.pipExitIcon)}</span>
						</media-pip-button>
						<media-fullscreen-button class="player-button">
							<span class="player-fs-enter">{@render icon(icons.fullscreenEnterIcon)}</span>
							<span class="player-fs-exit">{@render icon(icons.fullscreenExitIcon)}</span>
						</media-fullscreen-button>
					</media-controls-group>
				</media-controls>
			{/if}
		</media-container>
	</video-player>
</div>
