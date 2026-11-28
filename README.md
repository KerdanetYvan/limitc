# LimitC

[![CI](https://github.com/KerdanetYvan/limitc/actions/workflows/ci.yml/badge.svg)](https://github.com/KerdanetYvan/limitc/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/KerdanetYvan/limitc)](https://github.com/KerdanetYvan/limitc/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**LimitC shows your Claude Code usage limits in the Windows taskbar.**

A small widget next to the notification area, like the weather widget, with two gauges: the 5-hour session limit and the weekly limit. Hover it for details.

[Version française](README.fr.md)

> **Work in progress.** LimitC is not released yet. The sections below describe how it will work in v1.

<!-- Screenshot or GIF of the dark and light themes: docs/images/ -->

The interface is in French in v1.

## Requirements

- Windows 11 with a horizontal taskbar (main screen only in v1)
- Claude Code with a subscription, used from the terminal, the VS Code extension or the desktop app's Code tab
- Tested with Claude Code 2.1.332 (terminal, VS Code) and 2.1.330 (bundled in the desktop app)

## Install

1. Download and run the installer from the [latest release](https://github.com/KerdanetYvan/limitc/releases/latest). No administrator rights needed.
2. Install the Claude Code plugin that feeds the widget, from a terminal:

   ```
   claude plugin install limitc --marketplace KerdanetYvan/limitc
   ```

   At the prompt of a Claude Code session, the same command is `/plugin install limitc --marketplace KerdanetYvan/limitc`.

Then send any message in Claude Code: the gauges fill in.

### "Windows protected your PC"

The installer is not code-signed yet, so Microsoft Defender SmartScreen warns you on first launch. Click **More info**, then **Run anyway**. Signing is planned after the first releases.

## Updates

- **App**: LimitC checks GitHub for a new version at startup and once a day. A dot on the widget tells you; nothing installs without your click. You can turn the automatic check off from the right-click menu.
- **Plugin**: run `claude plugin update limitc@limitc`. Automatic updates of third-party marketplaces are off by default in Claude Code; to turn them on, run `/plugin`, open the **Marketplaces** tab, select `limitc` and enable auto-update.

## Privacy

- LimitC does not read or store your credentials. Usage data stays on your computer.
- The plugin writes your usage percentages, the active model and the context fill to `%LOCALAPPDATA%\LimitC`. It never writes conversation content.
- LimitC's only network connection is used to check for and download its own updates from GitHub. It can be turned off.

## Known limitations

- Usage from the Chat tab, Cowork or claude.ai does count toward your limits, but only shows up at Claude Code's next response on your PC (terminal, VS Code or the desktop app's Code tab). Those conversations run on Anthropic's servers, so the plugin cannot see them.
- API key users have no 5-hour or weekly limits, so there is nothing to show.
- Without Claude Code, the widget stays on its waiting screen.
- Not supported in v1: macOS, Linux, Windows 10, Claude Code running inside WSL, vertical taskbars.

## Uninstall

1. Windows Settings → Apps → Installed apps → LimitC → Uninstall.
2. `claude plugin uninstall limitc@limitc`
3. Optionally delete `%LOCALAPPDATA%\LimitC`.

## Troubleshooting

- **The widget does not appear**: restart Explorer (Task Manager → Windows Explorer → Restart). LimitC places itself back in the taskbar.
- **The widget stays on "Waiting for Claude Code"**: check the plugin is installed (`claude plugin list`), then send a message in Claude Code.
- **"Plugin to update"**: run `claude plugin update limitc@limitc`.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Not affiliated with Anthropic

LimitC is an independent project, not affiliated with, endorsed or sponsored by Anthropic. Claude and Claude Code are trademarks of Anthropic.

## License

[MIT](LICENSE)
