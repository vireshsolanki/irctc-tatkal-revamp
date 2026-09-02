// Fails the build if a server-only secret name leaks into the client bundle.
// Run after `next build`: node tools/check-bundle-secrets.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(process.cwd(), ".next", "static");
const needles = ["SARVAM_API_KEY", "api-subscription-key", "api.sarvam.ai"];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(js|mjs|css|json|txt)$/.test(entry)) out.push(path);
  }
  return out;
}

let files;
try {
  files = walk(root);
} catch {
  console.error(`check-bundle-secrets: ${root} not found — run \`next build\` first.`);
  process.exit(2);
}

const hits = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const needle of needles) {
    if (text.includes(needle)) hits.push(`${file}: contains "${needle}"`);
  }
}

if (hits.length) {
  console.error("check-bundle-secrets: server-only names found in the client bundle:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`check-bundle-secrets: ${files.length} client files clean.`);
