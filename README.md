# Chorus Room

A singing-head studio for the browser. Search for a song, cast up to three voices, and watch each CHIMERA head perform its own part.

![Three CHIMERA vocal tract heads in the Chorus Room studio](docs/studio.png)

## Try a song

1. Search **Twinkle** in **Your library**. Press **Play**, then **Add singer** to cast a lower harmony and a “doo” response.
2. Search **Never Gonna Give You Up**, **Take on Me**, or **Hello** in **Popular songs with lyrics**. Choose a community edition, then **Add song with lyrics**. The words and melody arrive together and CHIMERA sings the written syllables.
3. Search **Crazy Jane** and choose the Harriett Abrams edition in **Discover in OpenScore**. Chorus Room downloads the score and identifies the written vocal lines.
4. Choose up to three lines and a pronunciation mode. **Add to my library** saves the arrangement in this browser and opens it on stage. Press **Play** when the voices finish rendering.

The local library starts with seven arrangements across six titles. **Popular songs with lyrics** searches a pinned index of 747 community karaoke editions from razzertronic/usdx-songs. Song data is retrieved on selection and saved in the browser. Catalog presence does not promise that an edition is accurate or supported. The current renderer supports English, monophonic pitched vocal lines and 40-second excerpts. The discovery index covers **1,462 MusicXML editions** from a pinned OpenScore Lieder snapshot. Search and saved arrangements stay in the browser. Opening a discovery result retrieves that edition from GitHub through the site’s score endpoint. The repository stores community catalog metadata. Retrieved community lyric and note files stay out of this repository. Returning to an imported song uses the saved notes.

## Deploy on Vercel

Import this GitHub repository into a new Vercel project, keep the project root at the repository root, and choose Node.js 22.12 or later. The checked-in configuration uses **Vite**, runs **npm ci** and **npm run build**, and serves **dist**. The app needs no API keys. A small Vercel function retrieves catalog scores from GitHub. Building downloads the pinned upstream source and verifies its SHA-256 digest. CHIMERA's compiled WebAssembly engine ships in this repository.

## Run locally

With Node.js 22.12+, npm, curl and tar, use Vercel’s local runner to include the score endpoint. It may prompt you to link a Vercel project.

```sh
npm ci
npx vercel dev
```

For the production build and a static preview of saved songs:

```sh
npm run build
npm run preview
```

To run the browser smoke test against the build, set `CHROME_BIN` to a Chromium executable and run `node tests/studio.mjs`. The test imports a real edition, checks a nonzero playback signal, reloads the saved arrangement, and checks a narrow viewport.

## Working with scores

| Feature | Behavior |
| --- | --- |
| Karaoke | UltraStar notes include pitch, timing and a lyric syllable per note. The importer retains written syllables and vowel continuations. Unsupported rap, freestyle, duet, relative timing, overlapping notes and non-English editions produce an error. |
| Written parts | Imports monophonic vocal lines, including separate MusicXML voices. Instrumental accompaniment is excluded. |
| Playable extent | Imports complete notes in the first 40 seconds after the first vocal entrance, in written measure order. Repeats and jumps are played through once. |
| Lyrics | **Sing on la** works across languages. **English lyrics** uses the score’s syllables and CHIMERA’s English pronunciation dictionary. An incompatible syllable count produces an error. |
| Casting | Assign a written line and voice independently to each head. A repeated line doubles in unison. The three traditional trio arrangements include authored harmony and response lines. |
| Transport | Play, pause, seek or restart the shared Web Audio clock. Editing the cast restarts the arrangement. |
| Compatibility | The importer checks edition rights and usable vocal lines. Some indexed editions have unsupported vocal chords, transposition or notation. Titles outside the catalog produce an empty result. |

## Project map

- `src/karaoke.ts` parses UltraStar note and lyric timing. `src/KaraokeDiscovery.tsx` provides song search, preview and import.
- `api/karaoke.js` retrieves only selected editions from the pinned community index.
- `api/score.js` retrieves only scores present in the pinned index.
- `src/Discovery.tsx` and `src/score-import.ts` search editions, read compressed MusicXML and select vocal lines.
- `src/library.ts` defines the tick-based score, tempo map and local provider.
- `src/render.worker.ts` runs CHIMERA’s singing planner and vocal engine off the UI thread, generating both PCM audio and CHTL articulation data.
- `src/choir.tsx` mixes the separate stems and sends each track to its matching 3D head.
- `public/choir/` holds the seven starter scores. `scripts/index-openscore.py` refreshes the discovery index from its pinned source.
- `scripts/studio.mjs` assembles the site from the studio sources and pinned upstream engine. The native rendering utilities and score fixtures are also included for score preparation.

## Credits

Jameson Hodge’s [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth/tree/30f0e9377bfe58ef5c90a3efe5e08bbfd3eb04ef) supplies the physical voice model, singing planner and anatomical head renderer. See [LICENSE](LICENSE). The score catalog comes from the [OpenScore Lieder Corpus](https://github.com/OpenScore/Lieder/tree/38c5db510224d9facdc4b08d741fc788cfb58ea8), whose transcriptions are released under [CC0](fixtures/OpenScore-CC0.txt). Each imported arrangement retains a link to its edition. The additional community karaoke index points to [razzertronic/usdx-songs](https://github.com/razzertronic/usdx-songs/tree/e278c5851844b88734eaab0dcb34a3218a77e5f1). Its song metadata is indexed for lookup, and third-party rights remain with their holders. The community catalog is separate from OpenScore’s CC0 transcriptions. Bundled font, dictionary and dependency notices are listed in [notices](notices/).
