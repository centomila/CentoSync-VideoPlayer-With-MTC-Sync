# CentoSync

CentoSync is a web application that synchronizes video playback with Digital Audio Workstations (DAWs) using MIDI Time Code (MTC) or MIDI Clock with Song Position Pointer (SPP).

CentoSync has been tested with:

- Bitwig Studio 5.2 and 6.1
  - MTC
  - SPP (not recommended: loops aren't always signaled)
- Reason Studio 12 and 14
  - SPP
- FL Studio 2024
  - MTC with CentoSync's Alternative Start/Stop checkbox enabled
- WaveForm Tracktion
  - MTC with CentoSync's Alternative Start/Stop checkbox enabled
- Ableton Live 10 Suite
  - MTC with LiveMTC Max Plugin
  - SPP
- Ableton Live 12 Lite
  - SPP
- NI Maschine 2
  - SPP

Other DAWs, and new/previous versions of the listed DAWs should works fine as well.

MTC is the default and recommended mode.

## The Web App

The compiled web app is available for everyone to use for free. No cookies, no ads! 🥳

👉👉👉[https://centosync.centomila.com](https://centosync.centomila.com).👈👈👈

Check the interactive help documentation directly in the app.

Have fun!

## Features

- Synchronizes video player seek time with DAWs
- Supports both MIDI Timecode (MTC) and Song Position Pointer (SPP)
- User-friendly interface
- Video offset
- Embedded manual
- Picture in Picture (Use browser control)
- Dark mode and multiple themes
- Save settings to local storage
- Detailed video info

## Limitations

- MTC is always superior to SPP: use SPP only if the DAW can't send MTC.
- CentoSync doesn't work on mobile devices. Only desktop browsers are supported.
- In SPP Mode, synchronization is limited to the first 1024 bars (approximately 30 minutes at 120 BPM). This is due to a limitation in the MIDI protocol.
- In SPP Mode, if the tempo changes during the song, the position is right only when playback starts from the beginning. MTC doesn't have this limit.

## Technologies Used

- [Svelte](https://svelte.dev/)
- [SvelteKit](https://kit.svelte.dev/)
- [Vite](https://vite.dev/)
- [Skeleton](https://www.skeleton.dev/)
- [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
- [Video.js](https://videojs.com/)
- [MediaInfo](https://mediainfo.js.org/)

## Installation

1. Clone the repository
2. Install dependencies:

   ```bash
   npm install
   ```

## Usage

1. Start the development server:

   ```bash
   npm run dev
   ```

2. Open [http://localhost:5173](http://localhost:5173) in your browser
3. Allow MIDI access when prompted
4. Select a MIDI port from the dropdown menu
5. Send MTC messages to the selected port

For detailed instructions, please refer to the Help menu within the application.

## Testing

```bash
npm run check             # types
npm run lint              # format and lint
npm run test:unit         # timecode, tempo and clock
npm run test:integration  # the built app in Google Chrome, following a simulated DAW
```

`npm run sender` opens a small page that plays the part of a DAW: it sends MTC, MIDI clock and SPP to a
real (virtual) MIDI port, with any frame rate and tempo.

## Contributing

Testers and contributions are welcome! Please see the [Contributing Guidelines](CONTRIBUTING.md) for more information.

## License

This project is licensed under the [MIT License](LICENSE.md).

## Support

For questions or issues, please [open an issue](https://github.com/centomila/CentoSync-VideoPlayer-With-MTC-Sync/issues) on GitHub.

### Say thanks

CentoSync is free. No cookies, no ads.

If it's useful to you, give my music a listen. Whether you love it or not, someone out there enjoys it: [centomila.com/music](https://centomila.com/music/)

If music isn't your thing, a tip on [Patreon](https://www.patreon.com/Centomila) works too. And if that's not in your budget, no worries at all.
