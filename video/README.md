# Demo film

Builds the submission video from the live site, with no hand screen recording.

```bash
cd video && npm ci                 # Remotion, once
npx tsx narrate.ts                 # narration (edge-tts, en-IN-NeerjaNeural, −4%)
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npx tsx capture.ts
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npx tsx render.ts   # edit, sound, subtitles, thumbnail, checks
```

`edge-tts` must be on the PATH (`pip install edge-tts`). Capture signs in as the
demo owner from `DEMO_EMAIL`/`DEMO_PASSWORD` (environment or `.env.local`), else
`.qa/owner.json`. `CLIPS=C4,C5` recaptures only some clips. Anything the capture
creates (the answer link, invitations) is turned off at the end.

Outputs: `submission/video/nuskha-demo.mp4` (not committed), `nuskha-demo.srt`,
`narration.txt`, and `video/thumbnail.png`. `THUMB_ONLY=1` renders just the
thumbnail. With `CHROME_PATH` set, rendering uses the installed Chrome (Remotion's
own headless shell failed to load its ICU data on this Mac). `render.ts` fails if the film runs
past 2:55, the loudness is off −14 LUFS, the true peak reaches −1 dBTP, or a
silence runs longer than 1.2 s.

## Two cuts

Without a family recording, the **sample cut** is built from the public licensed
sample and the demo account, and every line describes what is on screen.

The **family cut** opens on Dadi's own clip. To build it:

1. Put her video in `demo-assets/` (never committed), upload it on the demo
   account, process it, and get at least one real answer through her `/pucho` link.
2. Create `demo-assets/dadi.json`:

```json
{
  "video": "dadi-halwa.mp4",
  "open": { "from": 12.0, "to": 19.5, "words": "थोड़ा सा घी…", "caption": "Just a little ghee…" },
  "recipeId": "<her recipe's id from the address bar>",
  "cook": "Dadi",
  "relation": "Dadi",
  "dish": "Gajar ka halwa"
}
```

3. Run the three steps again. The scene list and both scripts are in `script.ts`.
