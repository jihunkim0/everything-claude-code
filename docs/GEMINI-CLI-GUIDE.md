# Gemini CLI Integration Guide

Everything JK (JK) provides native, zero-friction hook integration for the **Google Gemini CLI**. 

## How It Works

Gemini CLI stores its hook configurations inside `.gemini/settings.json`. During installation, the JK target adapter (`scripts/lib/install-targets/gemini-project.js`) automatically translates JK's `hooks.json` schema into the Gemini CLI format and merges it directly into your settings.

### Schema Translation Map

JK hardcodes the following deterministic schema translation during installation:

| JK Event | Gemini CLI Event | Description |
| :--- | :--- | :--- |
| `PreToolUse` | `beforeToolSelection` | Fires before a tool executes (GateGuard, Policies). |
| `PostToolUse` | `afterModel` | Fires after a tool succeeds (Quality Gates, Telemetry). |
| `PostToolUseFailure` | `afterModel` | Fires on tool errors (Auto-research, Recovery). |
| `Stop` | `afterAgent` | Fires when the agent thought loop completes (Formatters). |
| `SessionStart` | `sessionStart` | Initializes context. |
| `SessionEnd` | `sessionEnd` | Saves history/metrics. |
| `PreCompact` | `preCompress` | Runs before context window truncation. |

## In-Depth Documentation

### The Translation Logic
Unlike the manual `gemini hooks migrate --from-claude` command, the JK installer handles mapping locally. 
It flattens JK's nested `hooks` arrays into flat command objects required by Gemini.

```json
// Example Output in .gemini/settings.json
{
  "hooks": {
    "beforeToolSelection": [
      {
        "matcher": "Bash",
        "command": "node scripts/hooks/run-with-flags.js ...",
        "description": "Consolidated Bash preflight",
        "async": false,
        "timeout": 30000
      }
    ]
  }
}
```

### Extending Gemini Hooks
If you write new hooks specifically for Gemini CLI, you can place them in `.gemini/settings.json` manually. However, if you are writing JK-compatible hooks, add them to `hooks/hooks.json` using the standard Claude events, and the installer will automatically port them to Gemini.
