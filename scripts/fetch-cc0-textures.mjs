import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TARGET_DIR = path.resolve('public/assets/textures');
const SLUGS = ['red_laterite_soil_stones', 'aerial_grass_rock', 'weathered_planks'];
const HEADERS = { 'User-Agent': 'RedDirtAssetPipeline/1.0 (Blendly.Tech)' };

async function main() {
  await mkdir(TARGET_DIR, { recursive: true });
  for (const slug of SLUGS) {
    const res = await fetch(`https://api.polyhaven.com/files/${slug}`, { headers: HEADERS });
    if (!res.ok) throw new Error(`Poly Haven lookup failed for ${slug}: ${res.status}`);
    const data = await res.json();
    const diffuseUrl = data?.Diffuse?.['1k']?.jpg?.url;
    if (diffuseUrl) {
      const imgRes = await fetch(diffuseUrl, { headers: HEADERS });
      const buf = Buffer.from(await imgRes.arrayBuffer());
      await writeFile(path.join(TARGET_DIR, `${slug}_diff_1k.jpg`), buf);
      console.log(`Saved CC0 texture: ${slug}_diff_1k.jpg`);
    }
  }
}

main().catch((err) => {
  console.warn('[CC0 Texture Fetch] Using built-in procedural PBR DataTextures:', err.message);
});
