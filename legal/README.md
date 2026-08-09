# Legal Documents

This folder is the single source of truth for legal and privacy notices.

- `LEGAL_VERSION`: `2026-07-09`
- Bump `LEGAL_VERSION` whenever any legal text changes in this folder.
- The app stores the accepted version in local storage and shows the gate again when the version changes.
- The Help / OpenTrading menu always opens both notices in read-only mode, including after acceptance and in self-hosted web mode where no acceptance gate is required.

Files:

- `RISK_DISCLAIMER.md`: shared trading/demo risk disclaimer shown in Electron and hosted demo.
- `PRIVACY_DESKTOP.md`: privacy notice for Electron/local desktop usage.
- `PRIVACY_HOSTED.md`: privacy notice for hosted demo usage.
- `license-header.txt` + `*-license-headers.mjs`: BUSL header apply/check (see `make check-license-headers`).
- `product-metadata.json`: canonical tagline/description/keywords for `make metadata-check` (CI).

## Header check scope

`make check-license-headers` checks project-owned Rust under `backend/`,
`wasm/src/`, Cargo TOML files, and Tauri; TypeScript, JavaScript, HTML, CSS
and SCSS under `frontend/apps/`;
selected Electron and legal JavaScript; automation under `make/`,
`desktop/scripts/`, and the top level of `docker/`; Dockerfiles, SQL and
configuration under `docker/`; and Make includes and GitHub workflow files.
It also checks top-level Markdown guides under `backend/`, `frontend/`,
`desktop/tauri/`, and `docs/`.
`make test-license-headers` tests insertion behavior.
`make apply-license-headers` applies the matching comment style; use
`node legal/apply-license-headers.mjs --dry-run` first.

This is not yet a complete inventory of every repository file. Generated
outputs, vendored/third-party material, binary assets, lockfiles, and
comment-incompatible formats require separate attribution or an explicit
inventory; do not insert BUSL notices into third-party files. Existing
third-party licenses must be preserved. This tooling does not change the
terms of the root `LICENSE`.
