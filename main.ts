// Scrapline's hand-in program (Node 22, standard library only). It copies game/ and screenshots/
// from this repository to the output directory and writes dossier.json with the kit's
// buildDossier, byte for byte the one the gate rebuilds. MAKEFUN_OUTPUT_DIR stands in for /output
// outside the grader:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits: beyond these it refuses the entry, so buildDossier refuses it here too.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) rmSync(join(out, dir), { recursive: true, force: true });
mkdirSync(join(out, 'game'), { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier);

// Print the Game block so a local run shows exactly what the judge's outline will count.
const dossierJson = JSON.parse(new TextDecoder().decode(dossier)) as { text: string };
console.log(`Scrapline handed in to ${out}/game plus ${out}/screenshots`);
console.log(dossierJson.text.split('\n## Sources')[0].replace(/^## Game\n\n/, ''));
console.log(`dossier.json: ${dossier.length} bytes`);
