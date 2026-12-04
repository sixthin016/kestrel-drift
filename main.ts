// main.ts — the entry program: hand the game in.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with buildDossier from vendor/makefun-game.ts (kit, unchanged).
// Standard library only. Runs twice in the grader; both runs write the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src).sort()) {
    const from = join(src, name);
    const to = join(dest, name);
    const st = statSync(from);
    if (st.isDirectory()) copyTree(from, to);
    else if (st.isFile()) cpSync(from, to);
  }
}

function main() {
  // The repository root is the directory holding this file, wherever the
  // grader mounts it; the output directory comes from the environment.
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  if (!existsSync(gameSrc)) throw new Error(`game/ not found under ${repoRoot}`);
  if (!existsSync(shotsSrc)) throw new Error(`screenshots/ not found under ${repoRoot}`);

  // Clear only the CONTENTS of outDir, never outDir itself: in the grader
  // /output is a root-owned mount point that cannot be removed (EACCES).
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
  copyTree(gameSrc, join(outDir, 'game'));
  copyTree(shotsSrc, join(outDir, 'screenshots'));

  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  const shotNames = readdirSync(join(outDir, 'screenshots')).sort();
  const gameFiles = readdirSync(join(outDir, 'game'));
  console.log(`dossier written: ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
  console.log(`screenshots: ${shotNames.join(', ')}`);
  console.log(`game entries: ${gameFiles.join(', ')}`);
}

main();
