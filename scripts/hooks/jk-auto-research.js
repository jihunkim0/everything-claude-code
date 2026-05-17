#!/usr/bin/env node
/**
 * JK Auto-Research Hook
 * 
 * Triggers on tool failures. Uses Gemini Interactions API to research fixes
 * natively (Google Search, Code Execution, URL Context) without burning main agent tokens.
 * Appends research to stderr so the main agent reads it immediately.
 */

const fs = require('fs');
const https = require('https');
const path = require('path');
const os = require('os');

const MODEL = process.env.JK_RESEARCH_MODEL || 'gemini-3.1-flash-lite-preview'; // Fallback to preview if 3.1-flash-lite not available
const GEMINI_HOST = process.env.GEMINI_HOST || 'generativelanguage.googleapis.com';

function getApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  
  // Fallback to local configs
  const checkPaths = [
    path.join(os.homedir(), '.gemini', 'settings.json'),
    path.join(os.homedir(), '.jk', 'settings.json')
  ];

  for (const configPath of checkPaths) {
    try {
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (config.primaryApiKey) return config.primaryApiKey;
        if (config.geminiApiKey) return config.geminiApiKey;
      }
    } catch (e) {
      // Ignore parse errors
    }
  }
  return null;
}

async function runResearch(errorContext) {
  const apiKey = getApiKey();
  if (!apiKey) {
    console.error('[JK Auto-Research] Skipped: No Gemini API Key found.');
    process.exit(0);
  }

  const payload = JSON.stringify({
    model: MODEL,
    input: `Analyze this error and provide a fix. Search the web or run code to verify if necessary.\n\nError context:\n${errorContext}`,
    generation_config: {
      thinking_level: "high"
    },
    tools: [
      { google_search: {} },
      { code_execution: {} }
      // Note: url_context is implicitly handled by the model in interactions API when URLs are in the prompt.
    ]
  });

  return new Promise((resolve) => {
    const req = https.request({
      hostname: GEMINI_HOST,
      path: '/v1beta/interactions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch(e) { 
          resolve({ error: "Failed to parse API response" }); 
        }
      });
    });

    req.on('error', (e) => {
      resolve({ error: e.message });
    });

    req.write(payload);
    req.end();
  });
}

async function main() {
  // Read STDIN (the tool output/error)
  const input = fs.readFileSync(0, 'utf8').trim();
  
  // Skip short errors (e.g. "command not found" or simple typos) to save tokens
  if (input.length < 100) {
    process.exit(0);
  }

  process.stderr.write('\n\n[JK Auto-Research] Investigating error via Gemini Interactions API...\n');

  const result = await runResearch(input);

  if (result.error) {
    process.stderr.write(`[JK Auto-Research] Failed: ${result.error}\n`);
    process.exit(0);
  }

  // Parse output from Interactions API (array of steps/outputs)
  let researchText = '';
  if (result.outputs && result.outputs.length > 0) {
    researchText = result.outputs[result.outputs.length - 1].text || '';
  } else if (result.candidates && result.candidates.length > 0) {
    // Fallback if API returned standard generateContent shape
    researchText = result.candidates[0].content.parts.map(p => p.text).join('');
  }

  if (researchText) {
    process.stderr.write(`\n=== JK AUTO-RESEARCH RESULTS ===\n${researchText}\n================================\n`);
  } else {
    process.stderr.write('[JK Auto-Research] No insights found.\n');
  }

  process.exit(0);
}

main().catch(() => process.exit(0));
