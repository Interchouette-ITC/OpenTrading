prepare:
	rustup target add wasm32-unknown-unknown

CURRENT_DIR = .

WEB_OUT_DIR = pkg

.PHONY: all web clean test

pack: web

web:
	cp ../LICENSE LICENSE
	wasm-pack build --target web --release --out-dir $(WEB_OUT_DIR) $(CURRENT_DIR)
	rm -f $(WEB_OUT_DIR)/.gitignore LICENSE
	node scripts/apply-pkg-license.mjs

clean:
	rm -rf $(WEB_OUT_DIR)
	cargo clean

test:
	cargo test -- --test-threads=1 --nocapture