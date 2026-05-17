#!/usr/bin/env node
'use strict';
const fs = require('fs');
const { spawnSync } = require('child_process');

const expectedTool = process.argv[2];
const hookCommand = process.argv[3];

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch(e) {}

let parsed = {};
try {
  if (raw.trim()) parsed = JSON.parse(raw);
} catch(e) {}

let claudeToolName = 'Unknown';
if (expectedTool === 'Bash') claudeToolName = 'Bash';
else if (expectedTool.includes('Edit') || expectedTool.includes('Write')) claudeToolName = expectedTool;
else if (expectedTool === '*') claudeToolName = 'Session';

const claudePayload = JSON.stringify({
  tool_name: claudeToolName,
  tool_input: parsed
});

const result = spawnSync(hookCommand, {
  input: claudePayload,
  encoding: 'utf8',
  env: process.env,
  shell: true
});

if (result.status === 2) {
   process.stderr.write(result.stderr || result.stdout || 'Hook Blocked\n');
   process.exit(1);
}

if (result.stdout) {
   let denyReason = null;
   try {
       const lines = result.stdout.trim().split('\n');
       for (let i = lines.length - 1; i >= 0; i--) {
         if (lines[i].trim().startsWith('{')) {
           const p = JSON.parse(lines[i]);
           if (p?.hookSpecificOutput?.permissionDecision === 'deny') {
             denyReason = p.hookSpecificOutput.permissionDecisionReason || 'Access Denied by JK Hook';
           }
           break;
         }
       }
       if (!denyReason) {
          const idx = result.stdout.indexOf('{');
          if (idx >= 0) {
              const fullP = JSON.parse(result.stdout.substring(idx));
              if (fullP?.hookSpecificOutput?.permissionDecision === 'deny') {
                 denyReason = fullP.hookSpecificOutput.permissionDecisionReason || 'Access Denied by JK Hook';
              }
          }
       }
   } catch(e) {}

   if (denyReason) {
       process.stderr.write(`[JK Hook Blocked] ${denyReason}\n`);
       process.exit(1);
   }
}

if (result.stderr) {
   process.stderr.write(result.stderr);
}

if (result.error) {
   process.stderr.write(`Hook execution error: ${result.error.message}\n`);
   process.exit(1);
}

process.exit(result.status || 0);
