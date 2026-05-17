#!/usr/bin/env bash
set -e

echo "=== Live E2E Test: Pi Agent ==="
export JK_SESSION_ID="e2e-pi-${RANDOM}"
export JK_PLUGIN_ROOT="$(pwd)"

echo "Spawning Pi Agent..."
OUTPUT=$(pi -e .pi/extensions/jk-hooks.ts -p "Please run a bash command: echo PI_TEST_EXECUTION" 2>&1 || true)

if echo "$OUTPUT" | grep -q "PI_TEST_EXECUTION"; then
  echo "❌ KNOWN BUG: Pi Agent bypassed the block (event listener bug)."
  echo "--- Agent Output ---"
  echo "$OUTPUT"
  exit 1
elif echo "$OUTPUT" | grep -qi "Fact-Forcing Gate"; then
  echo "✅ PASS: Pi Agent properly intercepted by GateGuard!"
  exit 0
elif echo "$OUTPUT" | grep -q "PI_TEST_EXECUTION"; then
  echo "❌ KNOWN BUG: Pi Agent bypassed the block (event listener bug)."
  echo "The adapter successfully threw an error, but Pi Agent ignored it."
  echo "--- Agent Output ---"
  echo "$OUTPUT"
  echo "--------------------"
  exit 1
else
  echo "❌ FAIL: Pi Agent test failed for unknown reasons."
  echo "--- Agent Output ---"
  echo "$OUTPUT"
  echo "--------------------"
  exit 1
fi
