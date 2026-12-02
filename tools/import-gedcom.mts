/**
 * Load a GEDCOM file into Supabase (or data/tree.json for local checks).
 *
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_KEY=... npm run import -- <file.ged> "Имя Фамилия"
 *   npm run import -- <file.ged> "Имя Фамилия" --local     # writes data/tree.json (git-ignored)
 *
 * The second argument is the person the app treats as "me" by default. Run it in your own terminal:
 * the service key must never go into the repo or a chat. The real tree is never committed.
 */
import { readFile } from "fs/promises";
import { parseGedcom } from "../core/gedcom.js";
import { displayName } from "../core/graph.js";
import { mkdir, writeFile } from "fs/promises";

const args = process.argv.slice(2);
const local = args.includes("--local");
const [file, rootName] = args.filter((a) => a !== "--local");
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

if (local) {
  const dir = new URL("../data", import.meta.url).pathname;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/tree.json`, JSON.stringify(tree));
} else {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_KEY, or pass --local.");
    process.exit(1);
  }
  const res = await fetch(`${url}/rest/v1/rodoslovnaya_state?on_conflict=key`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key: "tree", value: tree, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    console.error("Supabase said:", res.status, await res.text());
    process.exit(1);
  }
}
console.log(`saved ${Object.keys(tree.persons).length} persons, ${Object.keys(tree.families).length} families`);
