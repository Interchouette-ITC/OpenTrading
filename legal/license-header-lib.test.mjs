// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
import assert from "node:assert/strict";
import test from "node:test";
import { hasLicenseHeader, insertHeader } from "./license-header-lib.mjs";

test("inserts shell headers after the shebang and preserves CRLF", () => {
  const content = "#!/usr/bin/env bash\r\necho hello\r\n";
  const result = insertHeader(content, ".sh");
  assert.match(result, /^#!\/usr\/bin\/env bash\r\n# Copyright/);
  assert.ok(hasLicenseHeader(result));
  assert.equal(result.replaceAll("\r\n", "").includes("\n"), false);
  assert.equal(insertHeader(result, ".sh"), result);
  assert.ok(result.endsWith("echo hello\r\n"));
});

test("does not mistake the marker inside a string for a header", () => {
  assert.equal(hasLicenseHeader('const marker = "SPDX-License-Identifier: BUSL-1.1";\n'), false);
});

test("preserves Rust inner attributes", () => {
  const result = insertHeader("#![deny(warnings)]\nfn main() {}\n", ".rs");
  assert.match(result, /^\/\/ Copyright/);
  assert.ok(result.includes("#![deny(warnings)]\n"));
});

test("uses valid comment syntax for HTML, CSS, SQL and TOML", () => {
  for (const [extension, prefix] of [
    [".html", "<!-- Copyright"],
    [".md", "<!-- Copyright"],
    [".css", "/* Copyright"],
    [".sql", "-- Copyright"],
    [".toml", "# Copyright"],
  ]) {
    const result = insertHeader("content\n", extension);
    assert.ok(result.startsWith(prefix), extension);
    assert.ok(hasLicenseHeader(result), extension);
  }
});
