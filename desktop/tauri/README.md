<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# OpenTrading Tauri shell

Parallel desktop shell beside Electron. **Does not replace Electron.**

## Dual packaging

| Command                 | Packager | Linux artifacts (local Debian/Ubuntu)                      |
| ----------------------- | -------- | ---------------------------------------------------------- |
| `make desktop-electron` | Electron | AppImage + `.deb` + `.rpm`                                 |
| `make desktop-tauri`    | Tauri    | AppImage + `.deb` + `.rpm` (prefixed `OpenTrading-Tauri-`) |

Windows `.exe` / macOS `.dmg` need a Windows or Mac machine (or CI runners). On Linux both shells ship the same three package types.

`make desktop-tauri` stages runtime resources into `src-tauri/resources/` before
`npx tauri build`: Rust/MCP/PostgREST binaries, embedded Postgres, Nest `dist/`,
and a **copy of your build machine’s `node`** (from PATH via `stage-node.sh`). That
copy is **inside the AppImage/installer** — end users do not install Node and nothing
downloads Node at first launch. Electron does the same job differently: it runs Nest
with `ELECTRON_RUN_AS_NODE` on the Electron binary instead of shipping a separate
`node` binary.

Before packaging a versioned release, use `make version-set VERSION=x.y.z`
from the repository root to synchronize manifests and lockfiles, then run
`make metadata-check`. The release workflow validates committed versions
without rewriting them during packaging.

Development (`make tauri-dev`) still relies on Docker Postgres (`:5433`) and
PostgREST (`:2345`); no resources staging is needed for that workflow.

## Prerequisites

### Linux system packages (compile)

```bash
sudo apt install \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  librsvg2-dev \
  libdbus-1-dev \
  pkg-config \
  patchelf
```

See https://v2.tauri.app/start/prerequisites/

### Runtime (Phase 1 `make tauri-dev`)

- Docker Postgres on `:5433` and PostgREST on `:2345` (same as Electron `make desktop-dev`)
- Host `node` on `PATH` (Nest sidecar)
- Angular electron dist + Nest dist (`tauri-build-frontend`)
- Rust `open-trading-api` / `open-trading-mcp` (built by `tauri-dev`)

## Commands

| Target             | Behavior                                                           |
| ------------------ | ------------------------------------------------------------------ |
| `make tauri-spike` | Phase 0: UI only; expects Nest/Rust already up                     |
| `make tauri-dev`   | Phase 1+: splash → sidecars → main + native menus / AI chat window |

```bash
make tauri-dev
```

## Phase 2

- Native File / Edit / View / Help menu; actions emit `menu-action` (same ids as Electron).
- Angular `DesktopShellService` binds Electron preload **or** Tauri `listen` / `invoke`.
- **Open AI Chat** opens a second Tauri window on `#/ai-chat`.

## Layout

- `src-tauri/` — standalone Cargo project (not in `backend/` workspace)
- Sidecar binaries: prefer `desktop/electron/binaries/` (shared staging), else `backend/target/debug|release`
- Nest: `node frontend/dist/apps/api/main.js` (no `ELECTRON_RUN_AS_NODE`)
- Splash: `src-tauri/splash.html`
- Modules: `menu.rs`, `ai_chat.rs`, `sidecars.rs`, `env_config.rs`
