# JK Hooks & Fact-Forcing Gate Architecture

Everything JK (JK) utilizes a comprehensive hook system to intercept tool usage across the agent lifecycle. This document outlines the core hook functionalities, categorizes them by architectural patterns, and deep-dives into the flagship "GateGuard" Fact-Forcing mechanism.

## 1. Architectural Patterns & Takeaways

The JK hook system is not just a list of scripts; it implements specific cognitive and operational patterns to optimize AI agent behavior.

### Pattern A: Fact-Forcing Gates (The Blockers)
*   **Scripts:** `gateguard-fact-force.js`
*   **Mechanism:** A stateful deny-and-retry loop. It intercepts high-risk tools (`Edit`, `Write`, `Bash`), returns a `deny` decision, and demands empirical evidence (e.g., `grep` for importers, `glob` for duplicates).
*   **Takeaway:** **LLM self-evaluation does not work.** Asking "Are you sure?" results in hallucinated confidence. Cognitive friction (demanding facts) forces the agent to populate its context window with reality, preventing blast-radius damage.

### Pattern B: Policy Gates (Hard Stops)
*   **Scripts:** `config-protection.js`, `block-no-verify.js` (via bash dispatcher), `mcp-health-check.js`
*   **Mechanism:** Immediate hard blocks (Exit Code 2).
*   **Takeaway:** Agents will often "cheat" when stuck (e.g., turning off strict TypeScript rules instead of fixing the type error). Policy gates enforce discipline where the agent cannot be trusted to regulate itself.

### Pattern C: Deferred Batch Execution (Latency Optimizers)
*   **Scripts:** `post-edit-accumulator.js`, `stop-format-typecheck.js`
*   **Mechanism:** Instead of running heavy verification (`tsc`, `biome`) after *every* edit (high latency tax), the accumulator records the file paths. At the `Stop` phase, the batch script runs once.
*   **Takeaway:** **Agent latency matters.** Batching expensive verification steps at the end of the thought loop keeps the agent responsive.

### Pattern D: Informational Nudges (Soft Steering)
*   **Scripts:** `doc-file-warning.js`, `suggest-compact.js`, `design-quality-check.js`, `post-edit-console-warn.js`
*   **Mechanism:** Non-blocking execution (Exit Code 0) that injects warnings into `stderr`.
*   **Takeaway:** You can steer an agent without breaking its thought loop. Injecting "lint" messages post-edit ensures the agent cleans up its own mess on its next autonomous turn.

### Pattern E: Passive Monitors (Telemetry)
*   **Scripts:** `cost-tracker.js`, `evaluate-session.js`, `session-activity-tracker.js`
*   **Mechanism:** Fire-and-forget telemetry.
*   **Takeaway:** Observability must be detached from the critical path so it never interrupts tool execution.

### Pattern F: Translation Adapters (Universal Core)
*   **Scripts:** `.opencode/plugins/jk-hooks.ts`, `.cursor/hooks/adapter.js`
*   **Mechanism:** Maps native IDE events to JK's standard JSON payload and exit codes.
*   **Takeaway:** Logic lives in Node scripts, not IDE-specific configs. A universal hook core allows extreme portability across ecosystems.

---

## 2. The Hook Lifecycle

Hooks are registered in `hooks/hooks.json` and fire at specific lifecycle phases.

### PreToolUse (Safety & Validations)
*   **`pre:bash:dispatcher`**: Consolidated Bash preflight (tmux, push checks, GateGuard).
*   **`pre:write:doc-file-warning`**: Warns about non-standard documentation files.
*   **`pre:edit-write:suggest-compact`**: Analyzes tokens to suggest manual `/compact`.
*   **`pre:observe:continuous-learning`**: Captures initial parameters for analysis.
*   **`pre:governance-capture`**: Scans inputs for secrets, PII, and policy violations.
*   **`pre:config-protection`**: Hard-blocks modifications to linter/formatter config files.
*   **`pre:mcp-health-check`**: Blocks calls to unresponsive endpoints.
*   **`pre:edit-write:gateguard-fact-force`**: Pre-action fact-forcing gate.

### PostToolUse (Quality & Accumulation)
*   **`post:bash:dispatcher`**: Consolidated postflight for Bash.
*   **`post:quality-gate`**: Immediate quality checks on edits.
*   **`post:edit:design-quality-check`**: Warns if UI drifts toward generic "templates".
*   **`post:edit:accumulator`**: Records edited paths for deferred formatting.
*   **`post:edit:console-warn`**: Warns on leftover `console.log`.
*   **`post:session-activity-tracker`**: Records tool calls.

### PostToolUseFailure (Recovery)
*   **`post:mcp-health-check`**: Marks MCP servers unhealthy and attempts reconnects.

### Stop (Final Verification)
*   **`stop:format-typecheck`**: Runs batch format and typecheck.
*   **`stop:check-console-log`**: Final audit for debug statements.
*   **`stop:evaluate-session`**: Extracts reusable patterns.
*   **`stop:cost-tracker`**: Updates token burn and cost metrics.
*   **`stop:desktop-notify`**: System UI notification (macOS/WSL).
*   **`stop:session-end`**: Persists memory states.

### Session Lifecycle
*   **`session:start`**: Detects package managers, loads context.
*   **`pre:compact`**: Saves critical state out of context window.
*   **`session:end:marker`**: Cleanup hook.

---

## 3. Deep Dive: GateGuard Fact-Forcing Configurations

GateGuard intercepts tools and demands facts before allowing execution. It tracks state per-session in `~/.gateguard/state-<sessionKey>.json` to ensure idempotency.

### A. Edit & MultiEdit Gate (Triggers once per file)
Before modifying code, the agent must present:
1.  All files that import/require the target file (forces `grep_search`).
2.  The public functions/classes affected by the change.
3.  If processing data, the field names, structure, and date formats.
4.  A verbatim quote of the user's initial instruction.

### B. Write Gate (Triggers on new file creation)
Before creating a file, the agent must present:
1.  The files/lines that will call the new file.
2.  Confirmation that no duplicate file exists (forces `glob`).
3.  Data schemas (if applicable).
4.  Verbatim user instruction.

### C. Destructive Bash Gate (Triggers on dangerous commands)
Regex scans for dangerous commands (`rm -rf`, `git reset --hard`, `drop table`, `git push --force`). Before execution, the agent must present:
1.  A list of all files/data the command will modify or destroy.
2.  A one-line rollback procedure.
3.  Verbatim user instruction.

### D. Routine Bash Gate (Triggers once per session)
The first standard terminal command of the session is blocked. The agent must state:
1.  The user's request in a single sentence.
2.  What the specific command verifies or produces.
*(Read-only git commands bypass this gate).*