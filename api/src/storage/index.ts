import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import type { Tree } from "../../../core/types.js";

/** Where the real tree lives. `local` is a JSON file, `supabase` is a row in `app_state`. */
export interface TreeStorage {
  load(): Promise<Tree | undefined>;
  save(tree: Tree): Promise<void>;
}

const KEY = "tree";

function localStorage(): TreeStorage {
  const dir = process.env.DATA_DIR || path.resolve(process.cwd(), "../data");
  const file = path.join(dir, "tree.json");
  return {
    async load() {
      try {
        return JSON.parse(await readFile(file, "utf8")) as Tree;
      } catch {
        return undefined;
      }
    },
    async save(tree) {
      await mkdir(dir, { recursive: true });
      const tmp = `${file}.tmp`;
      await writeFile(tmp, JSON.stringify(tree));
      await rename(tmp, file);
    },
  };
}

function supabaseStorage(): TreeStorage {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!base || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are required when STORAGE=supabase");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  return {
    async load() {
      const res = await fetch(`${base}/rest/v1/app_state?key=eq.${KEY}&select=value`, { headers });
      if (!res.ok) throw new Error(`supabase load failed: ${res.status}`);
      const rows = (await res.json()) as { value: Tree }[];
      return rows[0]?.value;
    },
    async save(tree) {
      const res = await fetch(`${base}/rest/v1/app_state?on_conflict=key`, {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ key: KEY, value: tree, updated_at: new Date().toISOString() }),
      });
      if (!res.ok) throw new Error(`supabase save failed: ${res.status}`);
    },
  };
}

export function createStorage(): TreeStorage {
  return process.env.STORAGE === "supabase" ? supabaseStorage() : localStorage();
}
