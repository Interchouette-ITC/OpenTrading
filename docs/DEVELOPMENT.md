<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# Local development

[Documentation home](README.md) · [Make commands](MAKE.md) · [Database](DATABASE.md)

## Run the complete application

Install Docker with the Compose plugin and GNU Make. From the repository root:

```sh
test -f frontend/.env || cp frontend/.env.example frontend/.env
test -f backend/.env || touch backend/.env
make docker-run-dev
```

Compose requires both files even when empty. The frontend example provides a
local session secret; the container supplies local database credentials and
service addresses. Review [frontend configuration](../frontend/.env.example),
[backend configuration](../backend/README.md) and
[Compose settings](../docker/docker-compose.app.yml). Do not commit credentials.
The bundled passwords and JWT/session secrets are development defaults, not a
secure public deployment. `APP_PORT` changes the host UI port and
`MCP_HTTP_PORT` changes the loopback-only MCP port.

The default UI is `http://localhost:8080`; `/api/health` and
`/trading/health` on that host check the Nest and Rust services. MCP HTTP is
at `http://127.0.0.1:8181`. Foreground mode shows logs; for background mode use
`make docker-run-dev-detached`. Stop with `make docker-stop-dev`; it retains
the named data volume. **`make docker-clean-dev` deletes the volume.**

If startup fails, inspect the foreground logs or run
`docker compose -f docker/docker-compose.app.yml --project-directory . logs`;
check port conflicts,
the two environment files, image build errors, and Docker disk space. Schema
initialization and upgrades are explained in [Database](DATABASE.md).

## Develop services separately

Install Node.js 24 and npm, Rust with the toolchain selected in
`backend/rust-toolchain.toml`, Docker and Compose. Additional OS libraries are
needed for desktop builds. From the repository root:

```sh
make docker-run
make run
```

The first command starts PostgreSQL and PostgREST, not the web application;
the second builds MCP and runs the Rust API in the foreground. Configure the
`POSTGRES_*` variables required by the [backend](../backend/README.md) in the
API process environment. In other terminals, follow the
[frontend guide](../frontend/README.md) to start NestJS and Angular. Stop the
local data services with `make docker-stop`. The separate SQL service uses an
anonymous Docker volume: `make docker-run` removes and recreates its container
and does **not** automatically reattach the old volume. Back up or explicitly
manage that data before recreating the service. This differs from the complete
app's named volume.

See the [Electron](../desktop/electron/README.md) and
[Tauri](../desktop/tauri/README.md) guides for desktop development and
[Contributing](CONTRIBUTING.md) for checks and CI prerequisites.
