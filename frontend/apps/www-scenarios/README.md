# www-scenarios — Playwright scenarios (no asserts)

Twins of Cypress tests under `www-e2e`. Same stem / steps / orientation;
screenshots only (`npm run scenario:www`).

| Track    | Tool            | Asserts | PNG home                                                    |
| -------- | --------------- | ------- | ----------------------------------------------------------- |
| Scenario | this app        | No      | `apps/www-scenarios/screenshots/{stem}.pw.png` (gitignored) |
| Test     | www-e2e Cypress | Yes     | `…/screenshots/{Info,OB,List}/{stem}.cy.png`                |

## Run

```bash
# from frontend/
npm run scenario:www
npm run scenario:www -- --grep info-1001
```

Requires host hybrid `http://localhost:4200/` (skill `open-trading-dev-stack`).

**Deps:** Playwright packages are on **`frontend/package.json`** (`npm install`
from `frontend/`). This app has no separate install. Default browser is system
Chrome (`/usr/bin/google-chrome`) — **`npx playwright install` is not required**
for the default path.

**Theme (hard):** seed **light** via `display-settings` `themeMode: 'light'`
(`visitSidebar`) unless the scenario explicitly verifies dark theme. Same rule
as Cypress (rule `browser-mcp`).

Geometry: `apps/www-e2e/e2e-geometry.json` (window 1920×1900; H 1920×966 / V 1080×1796).
Chrome default (`/usr/bin/google-chrome`); `WWW_E2E_BROWSER=chromium` for Chromium.

## Information index (twin stems)

Stem = `{id}-{domain}-M-<action>` (bands: Info `1001…`, OB `2001…`, List `3001…`).
One shot → `M=1`. Several shots in one test → `M=1…N`.
Same stem both tracks: `{stem}.pw.png` ↔ `Info/{stem}.cy.png`.

Case catalogs (local Cursor skills): `.cursor/skills/open-trading-sidebar-tests/`.

```bash
npm run scenario:www:info
npm run scenario:www:ob
```
