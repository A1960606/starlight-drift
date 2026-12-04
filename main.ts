// STARLIGHT DRIFT — make.fun entry packager.
// Copies the playable game and its screenshots into the submission directory,
// then writes the canonical dossier the make.fun scorer reads.

import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

const root = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

async function main() {
  console.log(`STARLIGHT DRIFT // packaging entry into ${outputDir}`);

  await mkdir(outputDir, { recursive: true });
  for (const name of ['game', 'screenshots'] as const) {
    const source = join(root, name);
    const target = join(outputDir, name);
    await rm(target, { recursive: true, force: true });
    await cp(source, target, { recursive: true, preserveTimestamps: true });
    console.log(`copied ${name}/ -> ${target}`);
  }

  const dossier = buildDossier(outputDir, CAPS);
  const dossierPath = join(outputDir, 'dossier.json');
  await writeFile(dossierPath, dossier);

  console.log(`wrote ${dossierPath} (${dossier.byteLength} bytes)`);
  console.log('caps: text 163840 B, screenshots 4 x 262144 B, game 993 files / 50331648 B / 1000 B per path');
}

try {
  await main();
} catch (error) {
  if (error instanceof DossierError) {
    console.error('STARLIGHT DRIFT // dossier refused');
    console.error(`reason: ${error.message}`);
    console.error(`limit: ${error.limit ?? 'input (not a cap)'}`);
    console.error('The entry was not written. Fix the refused input and run main.ts again.');
    process.exit(1);
  }
  console.error('STARLIGHT DRIFT // packaging failed');
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
}
