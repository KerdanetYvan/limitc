# Contributing to LimitC

Thanks for your interest! Bug reports, ideas and pull requests are welcome.

## Before you start

- For anything bigger than a small fix, open an issue first so we can agree on the approach.
- The visual design follows the [Figma mockup](https://www.figma.com/design/S8iKqSLBR2D3QOPDXUK3r6/Claude-Usage-Task-Bar): please don't invent new screens, texts or icons.
- Be kind: this project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Setup (Windows 11)

You need:

- [Rust](https://rustup.rs/) (the version is pinned in `rust-toolchain.toml`; rustup installs it automatically)
- Visual Studio Build Tools with the "Desktop development with C++" workload
- [Node.js](https://nodejs.org/) (version in `.nvmrc`) and [pnpm](https://pnpm.io/)
- WebView2 (preinstalled on Windows 11)
- [Claude Code](https://code.claude.com/) to work on the plugin

```sh
cd app
pnpm install
pnpm tauri dev      # runs the widget in your taskbar with hot reload
pnpm bundle         # builds the NSIS installer
```

### Demo mode

The app reads readings from `%LOCALAPPDATA%\LimitC` unless `LIMITC_DATA_DIR` points elsewhere. To try the widget without Claude Code:

```powershell
node scripts/demo-readings.mjs C:\temp\limitc-demo normal   # or session-epuisee, hebdo-epuisee, expiree, attente
cd app; $env:LIMITC_DATA_DIR = "C:\temp\limitc-demo"; pnpm tauri dev
```

Running the script again with another scenario updates the widget live. While `pnpm tauri dev` runs, `http://localhost:1420/?gallery` shows every widget state in both themes.

## Repository layout

- `app/src/`: React UI (TypeScript, CSS Modules)
- `app/src-tauri/`: Rust backend (Tauri 2)
- `plugin/`: the Claude Code mod that writes usage readings
- `scripts/`: version tools
- `docs/`: specification, architecture, release process

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Checks

CI runs all of these on every pull request:

```sh
# in app/
pnpm lint && pnpm typecheck && pnpm test && pnpm format:check
# in app/src-tauri/
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
# at the root
claude plugin validate --strict ./plugin && claude plugin validate . && claude plugin test ./plugin
node scripts/check-versions.mjs
```

## Pull requests

- PR titles follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(widget): …`, `fix(plugin): …`, `docs: …`, `chore(release): v1.2.3`.
- PRs are squash-merged, so the title becomes the commit message.
- Keep the plugin's data contract additive: the app must keep reading readings from older plugin versions.
