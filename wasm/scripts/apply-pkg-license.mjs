#!/usr/bin/env node
// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * wasm-pack may omit or reset the license field in pkg/package.json and does not
 * copy the repo LICENSE into pkg/. Re-apply BUSL-1.1 after every pack.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const wasmDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(wasmDir, "..");
const pkgDir = join(wasmDir, "pkg");
const pkgPath = join(pkgDir, "package.json");
const rootLicense = join(repoRoot, "LICENSE");

const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.license = "BUSL-1.1";
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
copyFileSync(rootLicense, join(pkgDir, "LICENSE"));
