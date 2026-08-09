# Sidebar Cypress groups

Skill: `open-trading-sidebar-tests` (local Cursor). Sidebar layout contract lives
in Cursor docs only — not in this public tree.

| Group       | Path           | Run                            |
| ----------- | -------------- | ------------------------------ |
| List        | `list/`        | `npm run e2e:www:sidebar:list` |
| Order book  | `order-book/`  | `npm run e2e:www:sidebar:ob`   |
| Information | `information/` | `npm run e2e:www:sidebar:info` |
| Alerts      | `../alerts/`   | `npm run e2e:www:alerts`       |

**Legacy** folder `_legacy/` is empty and **excluded** from Cypress
(`excludeSpecPattern`). Cypress under the three groups is the source of truth;
Playwright scenarios are a live/TDD probe tool only — do not grow them.

## Browser + geometry (hard — one config)

Single source: `apps/www-e2e/e2e-geometry.json` + `scripts/browser-paths.mjs`.

|           | Default                  | Override                                          |
| --------- | ------------------------ | ------------------------------------------------- |
| Browser   | Google Chrome            | `WWW_E2E_BROWSER=chromium` (or `CYPRESS_BROWSER`) |
| Window    | 1920×1900                | `browserWindow` in `e2e-geometry.json`            |
| Viewports | H 1920×966 / V 1080×1796 | same JSON                                         |

**Entry (all paths):** `node apps/www-e2e/scripts/cypress/run.mjs …`

| Trigger           | Command                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| npm               | `npm run e2e:www:sidebar:info` (uses scripts/cypress/run.mjs)              |
| nx                | `npx nx e2e www-e2e` / `npx nx e2e-info www-e2e`                           |
| Agent TDD         | same npm/nx or `node apps/www-e2e/scripts/cypress/run.mjs --spec …`        |
| MCP `cypress_run` | **must** set `browser: "chrome"` (or `"chromium"`) — Electron is forbidden |

Electron is rejected in `support/e2e.ts` unless `WWW_E2E_ALLOW_ELECTRON=1`.

## Theme (hard)

Light by default: `visitSidebar` / `seedDisplaySettings` write
`open-trading.ui.display-settings` with `themeMode: 'light'`. Dark only when
the case is about dark. Rule `browser-mcp`.

## Screenshots

Rule `browser-mcp`. Cypress stems under
`frontend/dist/cypress/apps/www-e2e/screenshots/{Info,OB,List}/`.
Scenario `.pw.png` under `apps/www-scenarios/screenshots/` (gitignored).

Stem = `{id}-{domain}-M-<action>` with per-product bands (`1001…` Info,
`2001…` OB, `3001…` List).

## Information index (info-1001 … info-1019)

| Stem                               | Assert                                                       | Orient     |
| ---------------------------------- | ------------------------------------------------------------ | ---------- |
| `1001-info-1-load-horizontal`      | PERFORMANCE; 1D/1W/1M visible; **3M/6M/1Y % not.be.visible** | horizontal |
| `1002-info-1-load-vertical`        | **all** PERFORMANCE labels+% visible                         | vertical   |
| `1002-info-2-content-fit-vertical` | Info content-fit max; docked to sidebar bottom               | vertical   |
| `1003-info-1-scroll-horizontal`    | 3M/6M/1Y not.visible → scroll → **visible**                  | horizontal |
| `1004-info-1-drag-min-horizontal`  | drag to fixed min                                            | horizontal |
| `1005-info-1-drag-min-vertical`    | drag to fixed min                                            | vertical   |
| `1006-info-1`…`1006-info-4`        | delayed ticker: loading then loaded = info-1001 / info-1002  | both       |

info-1006 stems:

- `1006-info-1-loading-horizontal` / `1006-info-2-loaded-horizontal`
- `1006-info-3-loading-vertical` / `1006-info-4-loaded-vertical`

```bash
npm run e2e:www:sidebar:info
```

Indexed through **info-1021** (probe ready, contrast labels). Catalog:
`.cursor/skills/open-trading-sidebar-tests/cases-info.md`.

- `info-1024-chevron-toggle-chrome-y-stable` (both orientations): expanded
  Information paints exactly its `--detail-height-rem` slot (like the order
  book), and chevron collapse / expand never moves the header meta Y.

## Vertical order-book regressions

- `ob-2004-expand-mid-vertical`: opening the book checks the whole scroll slot
  against ancestor clips, the leftover boundary, and painted top/bottom points.
- `ob-2037-floor-open-one-gesture-down-walls-vertical`: the horizontal
  one-gesture fold case at vertical geometry, with travel sized from the slot.
- `ob-2040-open-ob-y-stable-info-drag-up-vertical`: Information stays expanded;
  Mid text and its bar must be visible after opening and at every sampled drag
  frame. After reaching content-fit maximum, another upward drag across the
  order book must not move its slot or let leftover obscure Mid or the bids.
- `ob-2068-open-deep-book-no-leftover-cover-vertical`: load a clean vertical
  layout with 20 asks and 20 bids, then only open the book (no stats drag).
  Check both fixture counts, Mid and the first bid, and reject leftover space
  below a clipped book body. Depth exceeding all available space may still
  scroll internally; a leftover gap must not consume space needed by that depth.
- `ob-2069-collapsed-info-max-drag-reopen`: open the book, collapse Information,
  drag its header upward by a full viewport, then reopen Information. Separate
  cases check the collapsed content-fit Y limit and the complete reopen sequence
  so a failed clamp does not prevent reproducing the jump and leftover overlap.
  Run the same sequence in vertical and horizontal geometry for comparison.
- `ob-2022` / `ob-2024` (vertical): Information, collapsed or expanded, never
  climbs above its content-fit Y max. In vertical that max is reached before
  the book folds to walls, so a full drag-up keeps the book body (the
  horizontal twins `ob-2021` / `ob-2023` still fold to walls).

## List index

| Stem                                 | Assert                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `3001-list-1-sections-handles-order` | Page stack list → orderbook-section → ob-leftover → detail-section; handles inside sections |
| `list-3002-default-start`            | Watchlist above collapsed OB                                                                |
| `list-3003-floor`                    | Watchlist height ≥ 6rem                                                                     |

Catalog: `.cursor/skills/open-trading-sidebar-tests/cases-list.md`.
