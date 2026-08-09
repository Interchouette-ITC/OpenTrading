<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# Electron desktop application

[Documentation home](../../docs/README.md) · [Tauri](../tauri/README.md) ·
[Release platforms](../../docs/RELEASING.md)

Electron provides a desktop shell for the Angular UI and local services.
Packaged builds stage the Rust API and MCP binaries, NestJS, PostgreSQL and
PostgREST alongside the app. The PostgreSQL sidecar stores its data under
Electron's user-data directory; reinstalling or cleaning build outputs is not
a database backup. The packaged app also has an update integration; release
availability and signing limitations are described in the release guide.

## Development

Install Node.js 24, npm, Rust, Docker and Compose. From the repository root:

```sh
make docker-run
make desktop-dev
```

Development uses the separate Docker PostgreSQL/PostgREST services.
`desktop-dev` builds the frontend and backend, stages Rust binaries, installs
Electron dependencies and starts the shell. Stop the services with
`make docker-stop`. See [local development](../../docs/DEVELOPMENT.md) for
environment setup and [Make commands](../../docs/MAKE.md) for side effects.

## Packaging

`make desktop-electron` invokes the host packaging script; it downloads or
stages additional runtime components and creates artifacts under
`desktop/electron/release/`. Packaging prerequisites and the published
platform matrix are in [Releasing](../../docs/RELEASING.md). `make
desktop-clean` removes staged binaries and release artifacts, not the user's
PostgreSQL data.
