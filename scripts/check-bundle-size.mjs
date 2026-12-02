import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Total across all route chunks combined + per-chunk limit to enforce lazy splitting
const MAX_TOTAL_CLIENT_JS_GZIP_BYTES = 250 * 1024;
const MAX_SINGLE_CHUNK_GZIP_BYTES = 100 * 1024;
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
let maxChunkBytes = 0;

for (const file of files) {
  const gzipSize = zlib.gzipSync(fs.readFileSync(file)).length;
  totalGzipBytes += gzipSize;
  if (gzipSize > maxChunkBytes) maxChunkBytes = gzipSize;
}

const totalKb = (totalGzipBytes / 1024).toFixed(2);
const maxKb = (MAX_TOTAL_CLIENT_JS_GZIP_BYTES / 1024).toFixed(2);
const largestKb = (maxChunkBytes / 1024).toFixed(2);
const singleLimitKb = (MAX_SINGLE_CHUNK_GZIP_BYTES / 1024).toFixed(2);

console.log(
  `Client JS chunks (gzipped): total ${totalKb} kB (limit ${maxKb} kB), largest chunk ${largestKb} kB (limit ${singleLimitKb} kB)`,
);

if (totalGzipBytes > MAX_TOTAL_CLIENT_JS_GZIP_BYTES) {
  console.error(`Bundle size check failed: total ${totalKb} kB exceeds ${maxKb} kB limit.`);
  process.exit(1);
}

if (maxChunkBytes > MAX_SINGLE_CHUNK_GZIP_BYTES) {
  console.error(
    `Bundle size check failed: largest chunk ${largestKb} kB exceeds ${singleLimitKb} kB limit.`,
  );
  process.exit(1);
}
