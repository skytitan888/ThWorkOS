#!/usr/bin/env node
/**
 * i18n completeness check: find t()/tr() keys in renderer that have no zh translation.
 * Run after every upstream merge to catch new English strings.
 *
 * Usage: node scripts/check-i18n-complete.cjs
 * Exit 0 = all keys covered, Exit 1 = missing keys found.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const RENDERER = path.join(ROOT, "src", "renderer");

// Recursively find .ts/.tsx files
function findFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith("__")) {
      results.push(...findFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.|\.spec\./.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

// Collect all t("key", ...) and tr("key", ...) calls
const keyRe = /\bt\(\s*["']([^"']+)["']\s*[,)]/g;
const trRe = /\btr\(\s*["']([^"']+)["']\s*[,)]/g;
const usedKeys = new Set();

for (const file of findFiles(RENDERER)) {
  const content = fs.readFileSync(file, "utf-8");
  let m;
  while ((m = keyRe.exec(content)) !== null) usedKeys.add(m[1]);
  while ((m = trRe.exec(content)) !== null) usedKeys.add(m[1]);
}

 // Collect all zh keys from locale files
 const LOCALES = path.join(RENDERER, "i18n", "locales");
 // Single-line entries:  "key": "value",
 // Multi-line entries:   "key":          (value on the next line)
 const zhKeyRe = new RegExp('^[ ]*"([^"]+)":[ ]*(?:"|$)', "gm");
 const zhKeys = new Set();

for (const file of fs.readdirSync(LOCALES)) {
  if (!file.startsWith("zh")) continue;
  const content = fs.readFileSync(path.join(LOCALES, file), "utf-8");
  let m;
  while ((m = zhKeyRe.exec(content)) !== null) zhKeys.add(m[1]);
}

// Find missing
const missing = [...usedKeys].filter((k) => !zhKeys.has(k)).sort();

if (missing.length === 0) {
  console.log(`✅ All ${usedKeys.size} used i18n keys have zh translations.`);
  process.exit(0);
} else {
  console.error(`❌ ${missing.length} keys missing zh translation (out of ${usedKeys.size} used):`);
  for (const k of missing.slice(0, 50)) {
    console.error(`  ${k}`);
  }
  if (missing.length > 50) console.error(`  ... and ${missing.length - 50} more`);
  process.exit(1);
}
