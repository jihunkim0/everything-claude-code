import { spawnSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Everything JK (JK) Hooks Adapter for Pi Agent
 * Dynamically reads JK hooks.json and maps them to Pi's lifecycle events.
 */
export default function jkHooksExtension(pi: ExtensionAPI) {
  
  function getHooksConfig() {
    const workspaceRoot = process.cwd();
    const localHooksPath = path.join(workspaceRoot, "hooks", "hooks.json");
    if (fs.existsSync(localHooksPath)) {
      return JSON.parse(fs.readFileSync(localHooksPath, "utf8"));
    }
    return null;
  }

  function runJkHooks(eventType: string, toolName: string, toolInput: any) {
    const config = getHooksConfig();
    if (!config || !config.hooks || !config.hooks[eventType]) return;

    for (const hookDef of config.hooks[eventType]) {
      if (hookDef.matcher !== "*" && !new RegExp(`^(${hookDef.matcher})$`, "i").test(toolName)) {
        continue;
      }

      for (const cmd of hookDef.hooks) {
        const inputPayload = JSON.stringify({ tool_name: toolName, tool_input: toolInput });
        
        const result = spawnSync(cmd.command, {
          shell: true,
          input: inputPayload,
          encoding: "utf8",
          cwd: process.cwd(),
          timeout: cmd.timeout || 30000,
          env: Object.assign({}, process.env, { JK_PLUGIN_ROOT: process.cwd() })
        });

        if (result.status === 2) {
          denyReason = (`[JK Hook Blocked] ${result.stderr || result.stdout}`);
        }

        if (result.stdout) {
          let denyReason = null;
          try {
            const lines = result.stdout.trim().split('\n');
            for (let i = lines.length - 1; i >= 0; i--) {
              if (lines[i].trim().startsWith('{')) {
                const payload = JSON.parse(lines[i]);
                if (payload?.hookSpecificOutput?.permissionDecision === 'deny') {
                  denyReason = payload.hookSpecificOutput.permissionDecisionReason || 'Access Denied by JK Hook';
                }
                break;
              }
            }
            if (!denyReason) {
              const fullPayload = JSON.parse(result.stdout.substring(result.stdout.indexOf('{')));
              if (fullPayload?.hookSpecificOutput?.permissionDecision === 'deny') {
                denyReason = fullPayload.hookSpecificOutput.permissionDecisionReason || 'Access Denied by JK Hook';
              }
            }
          } catch(e) {}
          
          if (denyReason) {
            throw new Error('[JK Hook Blocked] ' + denyReason);
          }
        }
        
        // Output warnings (Exit Code 0 with stderr output)
        if (result.stderr && result.status === 0) {
          process.stderr.write(`\n[JK Hook Warning] ${result.stderr}\n`);
        }
      }
    }
  }

  pi.on("tool_call", async (ctx: any) => {
    runJkHooks("PreToolUse", ctx.toolName || ctx.name, ctx.input || ctx.parameters);
  });

  pi.on("tool_result", async (ctx: any) => {
    const toolName = ctx.toolName || ctx.name;
    const result = ctx.result || {};
    
    if (result.isError) {
      runJkHooks("PostToolUseFailure", toolName, { error: result.content });
    } else {
      runJkHooks("PostToolUse", toolName, result.content);
    }
  });

  pi.on("session_start", async () => {
    runJkHooks("SessionStart", "session", {});
  });

  pi.on("session_end", async () => {
    runJkHooks("Stop", "session", {});
    runJkHooks("SessionEnd", "session", {});
  });
}
