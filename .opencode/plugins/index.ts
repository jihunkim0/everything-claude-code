/**
 * Everything JK (JK) Plugins for OpenCode
 *
 * This module exports all JK plugins for OpenCode integration.
 * Plugins provide hook-based automation that mirrors JK's hook system
 * while taking advantage of OpenCode's more sophisticated 20+ event types.
 */

export { JKHooksPlugin, default } from "./jk-hooks.js"

// Re-export for named imports
export * from "./jk-hooks.js"
