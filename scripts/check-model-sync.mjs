#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const adapterPath = path.join(repoRoot, "clinepass-adapter", "src", "models.ts");
const pluginPath = path.join(repoRoot, "opencode-clinepass", "src", "index.ts");

const [adapterSource, pluginSource] = await Promise.all([
  readFile(adapterPath, "utf8"),
  readFile(pluginPath, "utf8"),
]);

function extractAdapterIds(source) {
  const ids = new Set();
  const re = /\{\s*id:\s*"([^"]+)"/g;
  for (const match of source.matchAll(re)) ids.add(match[1]);
  return ids;
}

function extractPluginIds(source) {
  const ids = new Set();
  const re = /"([^"]+)":\s*\{\s*name:\s*"[^"]+"\s*\}/g;
  for (const match of source.matchAll(re)) ids.add(match[1]);
  return ids;
}

const adapterIds = extractAdapterIds(adapterSource);
const pluginIds = extractPluginIds(pluginSource);

const missingInPlugin = [...adapterIds].filter((id) => !pluginIds.has(id));
const extraInPlugin = [...pluginIds].filter((id) => !adapterIds.has(id));

if (missingInPlugin.length === 0 && extraInPlugin.length === 0) {
  console.log(`Model sync check passed (${adapterIds.size} models).`);
  process.exit(0);
}

console.error("Model sync check failed.");
if (missingInPlugin.length > 0) {
  console.error(`Missing in opencode plugin: ${missingInPlugin.join(", ")}`);
}
if (extraInPlugin.length > 0) {
  console.error(`Only in opencode plugin: ${extraInPlugin.join(", ")}`);
}
process.exit(1);
