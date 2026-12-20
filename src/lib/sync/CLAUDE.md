# Sync engine

MIDI message → `timecode.ts` + `frameRate.ts` / `tempo.ts` (decode) → `masterClock.ts` (DAW position as a function of time) → `videoChaser.ts` (moves the video) . `engine.ts` wires them to ports and stores. All but `engine.ts`, `midiInput.ts` and `videoChaser.ts` are pure. `engineRig.ts` runs the whole engine in Node with simulated time, MIDI and video: reproduce a sync bug there first (`engine.test.ts`).

- Times are those of the MIDI driver (`event.timeStamp`), not of the handler.
- A quarter frame timecode is complete 7/4 frames after the moment it describes.
- The video is corrected with small speed changes; a seek only above 0.3 s. Sync tests fail if there is a seek during steady playback.

- The MTC rate code is only a first guess: DAWs send other rates under the same four codes. `FormatDetector` learns the real one from the pace of the messages (5 s) and from how the numbers change; the user can also choose it (`mtcFrameRate`). To support another oddity, add a format in `frameRate.ts` and a case in the tests: never special-case a DAW in `engine.ts`.

## Limits of the tempo estimate

- A change below 1% made just before Play takes four beats to be told from the jitter of the clock (`noise` in `tempo.ts`): in SPP the video moves to the right place then.

## Measured on Chrome's player

- After a seek `currentTime` goes on for some 25 ms, then waits about 40 ms for the player: it's true only after `SETTLE_TIME`. `VideoChaser` learns this delay (`startDelay`) and seeks ahead of it: don't correct the speed before, it spoils the measure.
- With `preservesPitch` on, each change of speed from 1 loses 25 ms, with or without sound. It's off.

## Measured on Bitwig 6.1

- Full frames and quarter frames leave before Start, Stop and clock, by the latency of the project: 53 ms in an empty one, 158 ms seen elsewhere. Start→Stop matches the transport display to the millisecond, so Start is the reference (`lead`).
- With its 29 FPS the first position can't always be read (second 8 is 00:00:08:29): then the lead comes from how early the quarter frames began (`leadFromEarly`).
- On Stop, the full frame with the return position arrives before the Stop.
- On every loop it sends a full frame with the position of the loop **end**, then quarter frames from the start.
- Full frame positions are rounded down to the frame: up to one frame of error when starting from a point that isn't on a frame. MTC doesn't carry more.
- MIDI clock also runs while stopped.
- "29 FPS" is 29.97 with the drop frame code, but nothing is dropped: seconds are real time, the frame number is the count of 29.97 fps frames modulo 30. So they change at different moments (01:08:27, 01:09:29, 01:09:01). It's the format `29.97 Bitwig`.
- Until that format is recognised, a second that changes while the frame number goes on isn't followed (`detector.undecided`): it looked like a jump of one second, and the video went there and back.
- Without its SPP button it sends only Start, from any position.
- SPP: at a jump it sends Stop, pointer, Continue. At the end of a loop sometimes it does, sometimes it sends nothing at all: loops can only be followed with MTC.

`Daw` in `tools/midi-sender/daw.ts` reproduces the first two with `lead` and `returnTo`.

## Measured on Reason 14 (SPP only, it has no MTC output)

- A clock leaves together with Start and the next one is skipped: 41 ms, then 21 (at 120 BPM). Time is right, the count of clocks isn't: never derive the position from it. `TempoEstimator` skips the first clock after Start.
- Loops and jumps send Stop, pointer, Continue at the exact moment (or only the pointer, by option): the song is at the pointer then, not at the next clock.
- Play from a point off the grid: pointer and Continue leave when the song reaches the next sixteenth. A jump during playback to such a point rounds the pointer down instead: up to a sixteenth late, and nothing in the messages tells.
- Beyond sixteenth 16383 (bar 1024) the pointer stays there. Other DAWs start again from 0.
- The same project position is another time after a change of tempo, also while playing: the app follows at the next Start.
