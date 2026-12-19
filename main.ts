// SKYWARD SORTIE — submission entrypoint.
// Copies the static game and its screenshots into the output directory and
// writes the dossier the judge reads, using the kit's own dossier builder so
// the bytes match what the gate recomputes.

import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// The caps this competition's gate enforces, mirrored so a local run fails
// here rather than after submission.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1_000,
};

function copyTree(name: string): void {
  const from = join(root, name);
  const to = join(outDir, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

function main(): void {
  // Fail loudly on a half-built entry instead of shipping an empty dossier.
  for (const required of ["game/index.html", "screenshots"]) {
    if (!existsSync(join(root, required))) {
      throw new Error(`entry is incomplete: ${required} not found`);
    }
  }
  mkdirSync(outDir, { recursive: true });
  copyTree("game");
  copyTree("screenshots");
  const dossier = buildDossier(root, CAPS);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log(`skyward-sortie: game + screenshots copied, dossier ${dossier.length} bytes`);
}

main();
