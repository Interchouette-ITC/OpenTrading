<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# Browser WASM bindings

[Documentation home](../docs/README.md) · [Frontend](../frontend/README.md)

This standalone Rust project exposes indicator calculations to the browser.
The frontend consumes the committed [`pkg/`](pkg/) package; ordinary frontend
development does not require rebuilding it. The source and exported bindings
are in [`src/lib.rs`](src/lib.rs).

After changing the bindings or calculations, install Rust, the
`wasm32-unknown-unknown` target, `wasm-pack`, and Node.js, then run from the
repository root:

```sh
rustup target add wasm32-unknown-unknown
make pack
```

This runs a release `wasm-pack` web build and updates `pkg/`, including its
license metadata. Verify the frontend build and tests after regenerating it.
`make ci-wasm` performs Rust checks for this project; host tests alone do not
verify browser behavior. Root `make clean` preserves `pkg/`, whereas
`make -C wasm clean` removes it.
