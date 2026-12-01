import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// 200 kB budget (~170 kB Next.js 16 + React 19 baseline + ~30 kB headroom)
const MAX_CLIENT_JS_GZIP_BYTES = 200 * 1024;
const CHUNKS_DIR = path.join(process.cwd(), ".next", "static", "chunks");

if (!fs.existsSync(CHUNKS_DIR)) {
  console.error("Build chunks directory not found. Run `pnpm build` first.");
  process.exit(1);
}

function walkJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      results.push(fullPath);
    }
  }
  return results;
}

const files = walkJsFiles(CHUNKS_DIR);
let totalGzipBytes = 0;

for (const file of files) {
  const content = fs.readFileSync(file);
  totalGzipBytes += zlib.gzipSync(content).length;
}

const totalKb = (totalGzipBytes / 1024).toFixed(2);
const maxKb = (MAX_CLIENT_JS_GZIP_BYTES / 1024).toFixed(2);

console.log(`Total client JS chunks (gzipped): ${totalKb} kB (limit: ${maxKb} kB)`);

if (totalGzipBytes > MAX_CLIENT_JS_GZIP_BYTES) {
  console.error(`Bundle size check failed: ${totalKb} kB exceeds ${maxKb} kB limit.`);
  process.exit(1);
}
