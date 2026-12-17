# Agros presentation video

The CloudCamp Congress submission video (the "YouTube Video" item on the submission page), made in code with
[Remotion](https://www.remotion.dev) so every frame can be rebuilt from this folder. It has its own `package.json`;
the app's dependencies are untouched.

| Part | Where it comes from |
| --- | --- |
| Narration | `src/script.json` (one entry per scene), spoken by ElevenLabs *George* (British English, `eleven_multilingual_v2`); Chakra's Bangla answer by *Ahasan* (`eleven_v3`). Audio and word timings in `assets/eleven/`; `python3 scripts/eleven-voice.py` builds `public/voice/` and `src/timing.json` (captions follow the word timings). `npm run voice` (macOS *Daniel*) is the old offline fallback |
| App screens | Screenshots of the running app (`npm run dev` at the repo root), English UI, 1600×900, in `public/shots/`; scroll-through clips in `public/rec/` from `scripts/record-pages.cjs` and Chakra's live Bangla answer from `scripts/record-chakra.cjs` (both need `PW_CORE=<playwright-core path>`) |
| Characters | Six chibi characters made with Canva AI image generation (originals in `assets/canva/`), backgrounds removed by `scripts/cutout.py` into `public/cast/` |
| Team and field photos | `public/team/` at the repo root (the team's own proof file; see `src/data/team.js` for what may be shown) |
| Logo | `public/icon.svg` at the repo root |

```bash
npm install
python3 scripts/eleven-voice.py   # after saving new ElevenLabs audio + words in assets/eleven/
npm run studio         # preview and adjust in the browser
npm run render         # out/agros-presentation.mp4 (final: add -- --crf=16 --jpeg-quality=100 --x264-preset=slow --audio-bitrate=320k)
node scripts/export-editors.mjs   # out/editors/: scene clips, narration, SRT, EDL, YouTube chapters
```

Change the words in `src/script.json`, re-voice that scene in ElevenLabs (same text, one take), save `<id>.mp3` and
`<id>.words.json` in `assets/eleven/`, then run `python3 scripts/eleven-voice.py` and `npm run render`. The
training-data figure (about 210 GB) is measured in `docs/evidence/training-data-sizes.tsv` (`npm run data:training-size`). Every claim in the narration must
be one the repo can back (see `docs/EVIDENCE.md`, `docs/BUSINESS_MODEL.md`, `src/data/team.js`); the farmers and
the field trial rules in `AGENTS.md` apply here too.

To finish in another editor: import `out/editors/agros-timeline.edl` (DaVinci Resolve: File > Import > Timeline;
Premiere Pro: File > Import) with the clips in `out/editors/scenes/`, or drop the MP4 and `agros-captions.srt` into
CapCut. `agros-narration.wav` is the voice track alone, for replacing it with a team member's voice.
