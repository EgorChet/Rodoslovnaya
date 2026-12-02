/**
 * Load a GEDCOM file into the local data store (data/tree.json), or into Supabase.
 *
 *   npx tsx tools/import-gedcom.mts <file.ged> "Имя Фамилия"
 *
 * The second argument is the person the app treats as "me". The real tree is written to
 * data/ (git-ignored) and never committed. For Supabase set STORAGE=supabase, SUPABASE_URL
 * and SUPABASE_SERVICE_KEY in the environment (never in the repo).
 */
import { readFile } from "fs/promises";
import { parseGedcom } from "../core/gedcom.js";
import { displayName } from "../core/graph.js";
import { createStorage } from "../api/src/storage/index.js";

const [file, rootName] = process.argv.slice(2);
if (!file) {
  console.error('usage: npx tsx tools/import-gedcom.mts <file.ged> "Given Surname"');
  process.exit(1);
}

const bytes = await readFile(file);
const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
const tree = parseGedcom(text);

if (rootName) {
  const want = rootName.trim().toLowerCase();
  const hit = Object.values(tree.persons).find((p) => {
    const name = `${p.given} ${p.surname}`.trim().toLowerCase();
    const married = `${p.given} ${p.marriedName ?? ""}`.trim().toLowerCase();
    return name === want || married === want;
  });
  if (!hit) {
    console.error(`Nobody named "${rootName}" in the file.`);
    process.exit(1);
  }
  tree.rootId = hit.id;
  console.log(`me = ${displayName(hit)} (${hit.id})`);
}

process.env.DATA_DIR ??= new URL("../data", import.meta.url).pathname;
await createStorage().save(tree);
console.log(`saved ${Object.keys(tree.persons).length} persons, ${Object.keys(tree.families).length} families`);
