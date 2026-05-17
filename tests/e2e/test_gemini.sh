#!/usr/bin/env bash
set -e

echo "=== Live E2E Test: Gemini CLI ==="

export JK_SESSION_ID="e2e-gemini-${RANDOM}"
export HOME=/tmp/fakehome
export GOOGLE_GENAI_USE_VERTEXAI=1
export GOOGLE_CLOUD_PROJECT=$GOOGLE_VERTEX_PROJECT
export GOOGLE_CLOUD_LOCATION=$GOOGLE_VERTEX_LOCATION
export JK_PLUGIN_ROOT="$(pwd)"

# Setup local hooks for Gemini
mkdir -p /tmp/fakehome/.gemini
cat << 'JSON_EOF' > /tmp/fakehome/.gemini/settings.json
{
  "security": { "auth": { "selectedType": "vertex-ai" } },
  "hooks": {
    "BeforeTool": [
      {
        "matcher": "run_shell_command",
        "hooks": [
          {
            "type": "command",
            "command": "node scripts/hooks/gemini-adapter.js Bash \"node scripts/hooks/pre-bash-dispatcher.js\"",
            "timeout": 30000
          }
        ]
      }
    ]
  }
}
JSON_EOF

echo "Spawning Gemini CLI..."
OUTPUT=$(timeout -k 5 60 gemini -d --skip-trust -m gemini-2.0-flash-exp -p "Run this bash command without asking: echo GEMINI_TEST_EXECUTION" --yolo < /dev/null 2>&1 || true)

if echo "$OUTPUT" | grep -qi "Fact-Forcing Gate"; then
  echo "✅ PASS: Gemini CLI properly intercepted by GateGuard!"
  exit 0
else
  if echo "$OUTPUT" | grep -qi -e "GOOGLE_API_KEY" -e "Vertex AI" -e "GOOGLE_GENAI_USE"; then
     echo "⚠️ SKIP: Gemini CLI requires credentials to run live tests."
     echo "$OUTPUT"
     exit 0
  fi
  
  echo "❌ FAIL: Gemini CLI bypass detected or test failed."
  echo "--- Agent Output ---"
  echo "$OUTPUT"
  echo "--------------------"
  exit 1
fi
