// Video.js 10, loaded on demand: the player state and the controls on screen, no skin.
// No <media-hotkey>: keys stay with the app (L, H), and nothing but the sync engine moves the video.
import '@videojs/html/video/player';
import '@videojs/html/ui/container';
import '@videojs/html/ui/gesture';
import '@videojs/html/ui/controls';
import '@videojs/html/ui/controls-group';
import '@videojs/html/ui/play-button';
import '@videojs/html/ui/mute-button';
import '@videojs/html/ui/volume-slider';
import '@videojs/html/ui/time-slider';
import '@videojs/html/ui/slider-track';
import '@videojs/html/ui/slider-buffer';
import '@videojs/html/ui/slider-fill';
import '@videojs/html/ui/slider-thumb';
import '@videojs/html/ui/time';
import '@videojs/html/ui/time-group';
import '@videojs/html/ui/time-separator';
import '@videojs/html/ui/pip-button';
import '@videojs/html/ui/fullscreen-button';

export {
	fullscreenEnterIcon,
	fullscreenExitIcon,
	pauseIcon,
	pipEnterIcon,
	pipExitIcon,
	playIcon,
	restartIcon,
	volumeHighIcon,
	volumeOffIcon
} from '@videojs/html/icons/compat';
