<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub';
	import { faHeart } from '@fortawesome/free-solid-svg-icons/faHeart';
	import { TableOfContents, tocCrawler } from '@skeletonlabs/skeleton';
	import { appName } from '#lib/stores.js';
</script>

<div class="space-y-8 p-8 text-justify" use:tocCrawler={{ mode: 'generate' }}>
	<TableOfContents />

	<div>
		<h2 class="h2 mb-4" id="drawer-title">Support This Project</h2>
	</div>

	<hr />

	<div class="space-y-4">
		<h3 class="h3">
			<span><Icon icon={faGithub} class="mr-4" />Contribute to the Code</span>
		</h3>
		<p>
			<b>{$appName}</b> is open source! If you find a bug, please report it. And if you have ideas for
			improving the code, feel free to fork the GitHub repository and submit a pull request.
		</p>
	</div>

	<hr />

	<div class="space-y-4">
		<h3 class="h3">
			<span><Icon icon={faHeart} class="mr-4" />Say thanks</span>
		</h3>
		<p><b>{$appName}</b> is free. No cookies, no ads.</p>
		<p>
			If it's useful to you, give my music a listen. Whether you love it or not, someone out there
			enjoys it:
			<a href="https://centomila.com/music/" target="_blank" class="anchor">centomila.com/music</a>
		</p>
		<p>
			<i>
				My personal favorite is the album <a
					href="https://centomila.com/music/music-for-annoyed-robots/"
					target="_blank"
					class="anchor"
				>
					Music For Annoyed Robots
				</a>.
			</i>
		</p>
		<p>
			My music is also available for purchase on <a
				href="https://centomila.bandcamp.com/music"
				target="_blank"
				class="anchor"
			>
				Bandcamp
			</a>
			(full discography) and
			<a href="https://www.beatport.com/artist/centomila/1136112" target="_blank" class="anchor">
				Beatport
			</a> (techno tracks only).
		</p>
		<p>
			If music isn't your thing, a tip on Patreon works too. And if that's not in your budget, no
			worries at all.
		</p>

		<button
			class="variant-filled-primary btn w-full"
			on:click={() => {
				window.open('https://www.patreon.com/Centomila', '_blank');
			}}
		>
			patreon.com/Centomila
		</button>
	</div>
	<hr />
	<div class="space-y-4">
		<h3 class="h3">
			<span><Icon icon={faHeart} class="mr-4" />Send me a message</span>
		</h3>
		<p>
			I love hearing from real people! If you are not a spammy bot, feel free to drop me an email—I
			promise to get back to you as soon as I can 😉.<br />
			You can reach me here:
			<a href="https://centomila.com/contact/" target="_blank" class="anchor">
				https://centomila.com/contact/
			</a>.
		</p>
	</div>
</div>
