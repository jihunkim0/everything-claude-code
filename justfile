# Everything JK Integration Tests

default:
    @just --list

# Run all integration tests
test-all: test-gemini test-pi test-opencode test-hooks

# Test Gemini CLI adapter (LIVE E2E)
test-gemini:
    @./tests/e2e/test_gemini.sh

# Test Pi Agent adapter (LIVE E2E)
test-pi:
    @./tests/e2e/test_pi.sh

# Test OpenCode adapter
test-opencode:
    @echo "=== Testing OpenCode Adapter ==="
    test -f .opencode/plugins/jk-hooks.ts
    @echo "✅ OpenCode adapter structure check passed."

# Test native hook execution (GateGuard)
test-hooks:
    @echo "=== Testing Native Hooks (GateGuard) ==="
    @JK_SESSION_ID="test-${RANDOM}" JK_PLUGIN_ROOT="$(pwd)" node scripts/hooks/pre-bash-dispatcher.js <<< '{"tool_name":"bash", "tool_input":{"command":"echo test"}}' | grep -q 'deny' && echo "✅ GateGuard successfully blocked bash payload." || (echo "❌ Failed to block" && exit 1)

# Clean up test artifacts
clean:
    @echo "Cleaning up..."
    rm -f dummy_pi_test*.txt
    git clean -fd
    @echo "✅ Clean complete."
