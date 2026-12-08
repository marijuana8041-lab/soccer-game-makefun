// Cage Kings — make.fun entry hand-in (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library,
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps, as the kit's RULES.txt states them: the dossier text
// is capped at 160 KiB; game/ holds at most 993 entries and 48 MiB with
// index.html at most 1 MiB; screenshots/ holds at most 4 images of 256 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${reportRefusals(out)}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of the handed-in tree, one line
// each, so a local run shows all of them instead of only the first.
function reportRefusals(dir: string): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, rel: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      entries += 1;
      if (Buffer.byteLength(childRel) > 1000) found.push(`game/${childRel}: path over 1000 bytes`);
      const full = join(path, entry.name);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(full, childRel);
      else if (st.isFile()) {
        bytes += st.size;
        if (childRel === 'index.html' && st.size > INDEX_HTML_MAX_BYTES) {
          found.push(`game/index.html is ${st.size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
        }
      } else found.push(`game/${childRel}: not a plain file or directory`);
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('game/ is missing or not a directory');
  }
  if (entries > 993) found.push(`game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) found.push(`game/ totals ${bytes} bytes (max 50331648)`);

  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('screenshots/ holds no image');
    if (shots.length > DOSSIER_MAX_IMAGES) found.push(`screenshots/ has ${shots.length} files (max ${DOSSIER_MAX_IMAGES})`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > DOSSIER_MAX_BYTES) found.push(`screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`screenshots/${name}: bad name`);
    }
  } catch {
    found.push('screenshots/ is missing or not a directory');
  }
  return found.length > 0
    ? `buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):\n${found.map((line) => `  ${line}`).join('\n')}`
    : 'buildDossier refuses this entry, but no local check names why';
}
