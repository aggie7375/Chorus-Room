# Chorus Room

A studio for singing heads, powered by Jameson Hodge’s CHIMERA.

![Auld Lang Syne performed by three independently cast CHIMERA heads](docs/studio.png)

## Auld Lang Syne

The studio currently contains one complete arrangement. It sings all five Burns verses with the chorus after every verse, about **3 minutes 39 seconds** including the engine’s opening and release.

| Part | Performance |
| --- | --- |
| Alto | The complete words on the familiar upper melody |
| Middle · Tenor | The complete words on a separately written middle harmony |
| Low · Bass | The complete words on a moving low harmony |

All three voices sing every verse and chorus together. Their lyric syllables and note timings match, while their written pitch lines remain distinct. The harmonies change interval beneath the tune. Each part has its own native CHIMERA audio recording and articulatory telemetry, and each head reads the track assigned to it.

## Play and cast

Press **Play** to hear the complete trio. Use **Solo**, then **Play**, to listen to one part. **Hear all parts** returns to the ensemble.

Change a singer’s **Part** menu to swap assignments. Each active singer has a different part. Remove singers for a duet or solo, and use **Add singer** to restore a missing part. Each written part has its own fixed voice. Cast and solo changes return playback to the beginning.

The position slider seeks within the full performance. **Jump to** moves directly to any verse or chorus, and the lyrics panel follows that section. The restart button returns to the opening. Paused, resting and muted heads close their mouths.

## Run locally

Requires Node.js 22.12 or later, npm, curl and tar.

```sh
npm ci
npm run dev
```

For the production build:

```sh
npm run build
npm run preview
```

## Deploy on Vercel

Import this repository with the repository root as the project root. The included configuration selects Vite, installs with `npm ci`, builds with `npm run build`, and serves `dist`. Choose Node.js 22.12 or later.

The site serves the score and all three full-length performances as static assets. It needs no API keys. Its build downloads the pinned CHIMERA source and verifies the archive checksum. The compiled engine is included in `vendor/chimera.wasm`.

## Arrangement and rendering

`scripts/auld-lang-syne.py` is the readable arrangement source. It writes the version 1 score under `public/choir/auld-lang-syne/`, with a tempo map, 480 ticks per quarter note, per-note pitch and duration, lyric syllables, vowel continuations, source credits and ten form sections.

The alto uses the traditional melody in G, with same-pitch subdivisions where extra verse syllables require them. The text follows the five Burns verses, using the common first-verse wording and “my dear” refrain. The tenor and bass harmonies are original studio parts. Each is written note by note against the melody, using the same complete lyric syllables. Scots words retain their written spelling, with pronunciation hints for CHIMERA’s English front end. Pronunciation is approximate.

To prepare new native renders after changing the arrangement:

```sh
python3 scripts/auld-lang-syne.py
npm run build
node scripts/prepare-render.mjs
CHIMERA_CLI=/path/to/chimera python3 scripts/render-auld.py
npm run build
```

Use the native CLI built from the pinned CHIMERA revision linked below. Rendering requires ffmpeg. Temporary syllable inputs, WAVs and full-rate telemetry stay in the ignored `.render-input/` folder. The site ships mono MP3 stems and gzip-compressed CHTL v1 telemetry. Every second original native frame is retained, giving 31.25 Hz articulation playback with all telemetry fields preserved.

## Verification

`python3 scripts/audit-auld.py` checks the complete form, distinct part timelines, rests, audio duration and RMS, native pitch against written notes, telemetry headers and clock coverage. It requires Python, NumPy and ffmpeg.

After `npm run build`, set `CHROME_BIN` to a Chromium executable and run `node tests/studio.mjs`. This exercises the normal interface, compares each audible solo against independently decoded source audio, changes every assignment, checks all three head clocks, plays the complete song to its end, seeks to the final verse, and checks a narrow viewport.

## Adding a song

Songs are curated individually. Every addition must include the complete requested form, named written vocal parts, and separate audio and telemetry for those parts. Check each part in isolation and in the ensemble, including casting, rests, seeking and the final cadence. Record the exact form, source and remaining limits.

## Credits

Jameson Hodge’s [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth/tree/30f0e9377bfe58ef5c90a3efe5e08bbfd3eb04ef) supplies the physical voice model, singing planner and anatomical head renderer. See [LICENSE](LICENSE) and [dependency notices](notices/).

Auld Lang Syne’s traditional melody and Robert Burns’s text are public domain. References for the [Burns verses](https://en.wikisource.org/wiki/The_Poetical_Works_of_Robert_Burns/Auld_Lang_Syne) and [traditional melody and lyric variants](https://en.wikipedia.org/wiki/Auld_Lang_Syne) are also retained in the score. The studio choir arrangement are supplied under MIT.
