.PHONY: design design-web design-app test test-ts check-workspace check-rust-structure check-boundaries fmt lint topology

test: test-ts check

check:
	node scripts/check-workspace.mjs
	node scripts/check-rust-structure.mjs
	node scripts/check-policy-parity.mjs
	node scripts/check-boundaries.mjs
	node scripts/check-no-coucou-assets.mjs
	node scripts/check-design-tokens.mjs
	node scripts/check-log-fields.mjs
	node scripts/gen-capabilities.mjs --check
	node scripts/gen-topology.mjs --check

test-ts:
	node scripts/test.mjs

check-workspace:
	node scripts/check-workspace.mjs

test-rust:
	cargo test --workspace --all-targets

fmt:
	cargo fmt --all

lint:
	cargo clippy --workspace --all-targets -- -D warnings

# Regenerate docs/architecture/Project Topology.md (Mermaid project graph).
topology:
	node scripts/gen-topology.mjs

# Run the design app (apps/design) from a fresh clone. The script checks Node 24 and
# Bun 1.4.4 (it prints the install command, never installs), inits vendor/open-design,
# installs and builds only when needed, then starts the app.
design:
	@command -v node >/dev/null 2>&1 || { echo "design: Node 24 is required. Install it with: brew install node@24 && brew link --overwrite node@24"; exit 1; }
	@node scripts/design.mjs desktop

# The same app in a browser: the Open Design server and the Vite dev server together.
design-web:
	@command -v node >/dev/null 2>&1 || { echo "design: Node 24 is required. Install it with: brew install node@24 && brew link --overwrite node@24"; exit 1; }
	@node scripts/design.mjs web

# Build the design app as "Next Agent Design.app" for this Mac and install it in /Applications.
# The app keeps using this checkout for the Open Design server and the Design Studio builder.
design-app:
	@command -v node >/dev/null 2>&1 || { echo "design: Node 24 is required. Install it with: brew install node@24 && brew link --overwrite node@24"; exit 1; }
	@node scripts/design.mjs app
