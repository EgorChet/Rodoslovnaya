import { suggestPlaces } from "@core/quiz";
import type { Tree } from "@core/types";

/** Short place buttons for a person: where their own relatives were born, lived or married, nearest first. */
export function placeChips(tree: Tree | null, personId: string, max = 5): { label: string; value: string }[] {
  if (!tree) return [];
  const seen = new Set<string>();
  const out: { label: string; value: string }[] = [];
  for (const full of suggestPlaces(tree, personId, 14)) {
    const label = full.split(",")[0].trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key) || ["россия", "ссср", "российская империя"].includes(key)) continue;
    seen.add(key);
    out.push({ label, value: full });
  }
  return out.slice(0, max);
}
