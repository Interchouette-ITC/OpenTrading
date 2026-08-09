# Alert sound library

MP3 files in this folder are served at `/sounds/alerts/<filename>`.

## Naming

- Use abstract ids and filenames: `tone-{NN}-{codename}.mp3` (e.g. `tone-03-prism.mp3`).
- Labels in the catalog use `Tone NN · Codename`.
- Do **not** name files after trading concepts, directions, or alert actions.

## Regenerating sounds

From the `frontend` directory:

```bash
bash scripts/generate-alert-sounds.sh
```

Requires `ffmpeg` on PATH, or `@ffmpeg-installer/ffmpeg` (devDependency) for bundled binary.

## Adding a sound

1. Add a recipe to `frontend/scripts/generate-alert-sounds.sh` (or place an MP3 here).
2. Register it in `frontend/apps/www/src/app/core/constants/alert.constants.ts` (`ALERT_SOUND_CATALOG`).
3. Add an abstract SVG icon under `public/svg/sounds/` and a matching `svg-icon--sound-*` class in `_svg-icons.scss`.
4. Optional `tags` help browse/filter in the Alert sounds modal (acoustic words only: `bright`, `low`, `soft`, etc.).

## Catalog source of truth

The TypeScript catalog (`ALERT_SOUND_CATALOG` / `alertSoundCatalogEntries()`) is the runtime source of truth.
