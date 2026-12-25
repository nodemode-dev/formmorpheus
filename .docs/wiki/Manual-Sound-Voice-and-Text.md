# Manual: sound, voice, subtitles and text

Everything you hear and every word on screen, plus sending pictures to a Comfy server. The long form is "Importing media", "AI Voice", "Subtitles", "Text" and "Generate with Comfy" in `docs/MANUAL.md`.

## Sound

- **Bring sound in** with Import (Ctrl+I), Content, Add, **Audio...**, or a drop on the window. WAV, MP3, AAC, FLAC, Ogg and Opus play where the window can decode them; the block shows its waveform.
- **Record sound...** (Content, Add, or More in the Create card) records your microphone while the movie plays.
- **Separate audio and video** on a video block splits its sound onto a block of its own. **Volume** is on the block's menu, and a Volume lane keys it.
- View, **Preview Sounds before Import** lets you hear a file before it lands.
- Sound is the clock during playback, so picture and sound stay together. A sound can sit a frame or two behind the Playhead readout because of the speaker delay.

## AI Voice

Content, Add, **AI Voice...**: type what to say, choose a voice and press **Speak**. The speech lands at the Playhead on a sound track, ready for fades, pan, lip-sync and export.

| Where the voice comes from | What it needs |
|---|---|
| **Built-in voice** (Offline tab) | Set up once from the card: its own runtime (Python 3.10 to 3.13 on the computer) and a voice model of about 340 MB, about 500 MB in all. 54 voices, Speed 0.5 to 2. Desktop only. |
| **Voice app on this computer** (Offline tab) | A local speech server that answers the common speech API, at an address on this computer (default `http://127.0.0.1:8080`). **Check** lists its models and voices. This is how a cloned voice is used. |
| **Online voice** (Online tab) | Your own ElevenLabs key, kept in the system keychain. The text goes to that service only when you press Speak. |

The card shows where the built-in voice is kept, its size and the free room, with **Show folder**, **Change folder...** and **Remove the built-in voice**. A dropped download carries on where it stopped. The line under Speak says why Speak cannot run yet. On Android there is no built-in voice: use a voice app that runs on the same device, or an online voice.

## Subtitles

Content, Add, **Subtitles...**. Every change in the card is one undo step.

- Tick **Show subtitles in the video**: the line under the Playhead is drawn on the Stage and in every export, after the camera.
- **The look**, one for all lines: Font, Size (2 to 15 percent of the height), Position (Top, Middle, Bottom), Text color and **Dark band behind the words**.
- An AI voice adds its own lines, one per sentence. **From AI voices** makes them again after you trim or move a block.
- **Subtitles from this sound**: pick a recording, sound file or video block and the words are heard on this computer by Whisper base, a one-time download of about 80 MB (**Download the listening model**). Nothing is sent anywhere. Not on Android: type the lines, take them from AI voices, or import a file there.
- Edit a line's start, end and words in its row; **Add line at the playhead**; the bin deletes a line.
- **Import .srt or .vtt...**, **Export .srt** and **Export .vtt**.

## Text

Content, Add, **Text** (or Create, Text). Type the words and the Text card opens: font (bundled fonts and any you imported as TTF, OTF, WOFF or WOFF2), size, weight, color and alignment. Double-click the block to edit again.

## Generate with Comfy

Desktop only. Generate sends pictures from the movie to your own Comfy server running the Comfy-FormBridge-Suite pack and brings the results back as video blocks.

1. Preferences, **Comfy**: type the **Comfy server address** (default `http://127.0.0.1:8188`), press **Test**, and add a **Sign-in key** if the server needs one (**Save key**, **Forget key**).
2. Open Create, **Generate with Comfy...**, pick a **Mode**, select what it needs, and press **Generate**.

| Mode | Select |
|---|---|
| Fluid shot from flipbook keyframes | a Flipbook of painted keyframes |
| Animate a drawing | a Drawing, a Flipbook or a picture |
| Erase on a video, Add to a video, Relight a video | a video block and a Drawing above it painted over its first frame |
| Matte, Upscale | a video block |

**Progress** shows the queue place, the step and a preview; **Cancel** stops the job. Results land as one undo step on new tracks. When the server lacks a node pack, a node or a model, the card lists it in plain words. FormMorpheus does not run the generation itself.

Related: [[User-Manual]] · [[Manual-Characters-and-Scenes]] · [[Media-and-Export]]
