# Sync engine

MIDI message → `timecode.ts` / `tempo.ts` (decode) → `masterClock.ts` (DAW position as a function of time) → `videoChaser.ts` (moves the video) . `engine.ts` wires them to ports and stores. All but `engine.ts`, `midiInput.ts` and `videoChaser.ts` are pure and unit tested.

- Times are those of the MIDI driver (`event.timeStamp`), not of the handler.
- A quarter frame timecode is complete 7/4 frames after the moment it describes.
- The video is corrected with small speed changes; a seek only above 0.3 s. Sync tests fail if there is a seek during steady playback.

## Measured on Bitwig 6.1 (30 fps)

- Full frames and quarter frames leave about 53 ms before Start, Stop and clock. Start→Stop matches the transport display to the millisecond, so Start is the reference (`lead`).
- On Stop, the full frame with the return position arrives before the Stop.
- On every loop it sends a full frame with the position of the loop **end**, then quarter frames from the start.
- Full frame positions are rounded down to the frame: up to one frame of error when starting from a point that isn't on a frame. MTC doesn't carry more.
- MIDI clock also runs while stopped.

`Daw` in `tools/midi-sender/daw.ts` reproduces the first two with `lead` and `returnTo`.
