import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolved from the script's own location so it works from any working directory
const PORTRAITS_DIR = fileURLToPath(new URL('../public/assets/portraits/', import.meta.url));
const IMAGE_FILE = /\.(png|jpg|webp)$/i;

// No timestamp and a plain code-unit sort: re-running on an unchanged folder yields a byte-identical manifest
export async function buildPortraitManifest(dir) {
  const files = (await readdir(dir)).filter((f) => IMAGE_FILE.test(f)).sort();
  return { count: files.length, files };
}

async function main() {
  await mkdir(PORTRAITS_DIR, { recursive: true });
  const manifest = await buildPortraitManifest(PORTRAITS_DIR);
  await writeFile(path.join(PORTRAITS_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Portrait manifest updated (${manifest.count} high-res portraits indexed).`);
}

// Only run when invoked as `node scripts/generate-portraits-manifest.mjs`, not when imported by tests
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
