const fs = require('fs');
const path = require('path');

const {
  createInstallTargetAdapter,
  createManagedOperation,
  isForeignPlatformPath,
} = require('./helpers');

function readJsonObject(filePath, label) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Failed to parse ${label} at ${filePath}: ${error.message}`);
  }
  return parsed;
}

function translateClaudeToGeminiHooks(claudeHooksObj) {
  const geminiHooks = {};
  
  // Mapping Claude -> Gemini CLI
  const schemaMap = {
    'PreToolUse': 'beforeToolSelection',
    'PostToolUse': 'afterModel',
    'PostToolUseFailure': 'afterModel',
    'Stop': 'afterAgent',
    'SessionStart': 'sessionStart',
    'SessionEnd': 'sessionEnd',
    'PreCompact': 'preCompress'
  };

  if (claudeHooksObj && claudeHooksObj.hooks) {
    for (const [claudeEvent, hookArray] of Object.entries(claudeHooksObj.hooks)) {
      const geminiEvent = schemaMap[claudeEvent] || claudeEvent;
      if (!geminiHooks[geminiEvent]) {
        geminiHooks[geminiEvent] = [];
      }
      
      for (const hookDef of hookArray) {
        // Flatten the inner hooks array per Claude's schema
        if (hookDef.hooks && Array.isArray(hookDef.hooks)) {
          for (const cmd of hookDef.hooks) {
            geminiHooks[geminiEvent].push({
              matcher: hookDef.matcher || "*",
              command: cmd.command,
              description: hookDef.description || "",
              async: cmd.async || false,
              timeout: cmd.timeout || 30000
            });
          }
        }
      }
    }
  }
  
  return geminiHooks;
}

function createGeminiHooksMergeOperation({ moduleId, repoRoot, sourceRelativePath, destinationPath }) {
  const sourcePath = path.join(repoRoot, sourceRelativePath);
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
    return null;
  }

  const claudePayload = readJsonObject(sourcePath, sourceRelativePath);
  const translatedHooks = translateClaudeToGeminiHooks(claudePayload);

  return createManagedOperation({
    kind: 'merge-json',
    moduleId,
    sourceRelativePath,
    destinationPath,
    strategy: 'merge-json',
    ownership: 'managed',
    scaffoldOnly: false,
    mergePayload: { hooks: translatedHooks },
  });
}

module.exports = createInstallTargetAdapter({
  id: 'gemini-project',
  target: 'gemini',
  kind: 'project',
  rootSegments: ['.gemini'],
  installStatePathSegments: ['jk-install-state.json'],
  nativeRootRelativePath: '.gemini',
  planOperations(input, adapter) {
    const modules = Array.isArray(input.modules)
      ? input.modules
      : (input.module ? [input.module] : []);
    const { repoRoot, projectRoot, homeDir } = input;
    const planningInput = { repoRoot, projectRoot, homeDir };
    const targetRoot = adapter.resolveRoot(planningInput);

    return modules.flatMap(module => {
      const paths = Array.isArray(module.paths) ? module.paths : [];
      return paths
        .filter(p => !isForeignPlatformPath(p, adapter.target))
        .flatMap(sourceRelativePath => {
          
          if (sourceRelativePath === 'hooks/hooks.json') {
             const hookOp = createGeminiHooksMergeOperation({
                moduleId: module.id,
                repoRoot,
                sourceRelativePath: 'hooks/hooks.json',
                destinationPath: path.join(targetRoot, 'settings.json'),
             });
             return hookOp ? [hookOp] : [];
          }

          return [adapter.createScaffoldOperation(module.id, sourceRelativePath, planningInput)];
        });
    });
  },
});
