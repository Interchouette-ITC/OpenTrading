# Session identity (desktop shells)

Packaged OpenTrading (Electron **or** Tauri) uses anonymous session cookies (`ot_session`) instead of a shared `default` user id.

## Packaging

| Target   | Command                 | Linux packages                           |
| -------- | ----------------------- | ---------------------------------------- |
| Electron | `make desktop-electron` | AppImage + `.deb` + `.rpm`               |
| Tauri    | `make desktop-tauri`    | AppImage + `.deb` + `.rpm` (Tauri-named) |

Needs `rpm`/`rpmbuild` on the host (`sudo apt install rpm`). Both ship Nest / Rust / PostgREST / embedded Postgres. Dev: `make desktop-dev` (Electron) or `make tauri-dev` (Tauri) with Docker PG.

## Upgrading from an older AppImage

If watchlists or conversations still look empty or wrong after an update, delete embedded Postgres data once so the app recreates a fresh database:

```bash
rm -rf ~/.config/OpenTrading/postgres-data/
```

Then launch OpenTrading again.

## Secrets

`SESSION_SECRET` is passed to the Nest and Rust sidecars. For local packaged builds a fixed dev secret is fine. Hosted deployments must set a strong random value in the environment.
