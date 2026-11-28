# limitc (Claude Code plugin)

Feeds the [LimitC](https://github.com/KerdanetYvan/limitc) Windows taskbar widget with your Claude Code usage limits.

```
claude plugin install limitc --marketplace KerdanetYvan/limitc
```

At each measurement of a session, the plugin writes one small JSON file to `%LOCALAPPDATA%\LimitC\sessions\`: rate-limit percentages and reset times, the active model, and the context fill. It never writes conversation content, never reads credentials, and makes no network request.

LimitC is an independent project, not affiliated with, endorsed or sponsored by Anthropic. Claude and Claude Code are trademarks of Anthropic.
