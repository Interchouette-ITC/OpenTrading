// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const docs = resolve(dirname(fileURLToPath(import.meta.url)), "../../docs");
const root = resolve(docs, "..");

test("authored documentation has valid local Markdown links", () => {
  const missing = [];
  const files = [
    ...readdirSync(docs).filter((entry) => entry.endsWith(".md")).map((name) => join(docs, name)),
    ...["frontend/README.md", "backend/README.md", "backend/crates/mcp/README.md", "wasm/README.md",
      "desktop/electron/README.md", "desktop/tauri/README.md"].map((name) => join(root, name)),
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || /^(?:https?:|mailto:)/.test(target)) continue;
      if (!existsSync(resolve(dirname(file), decodeURIComponent(target)))) {
        missing.push(`${file}: ${target}`);
      }
    }
    for (const match of text.matchAll(/<img\s+[^>]*src="([^"]+)"/g)) {
      if (!/^(?:https?:|data:)/.test(match[1]) &&
          !existsSync(resolve(dirname(file), decodeURIComponent(match[1])))) {
        missing.push(`${file}: ${match[1]}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
