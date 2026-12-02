import type { Tree } from "./types.js";

export type EventKind = "birth" | "death" | "marriage";

export interface TimelineEvent {
  kind: EventKind;
  year: number;
  month?: number;
  day?: number;
  personIds: string[];
  place?: string;
  /** Original date text, shown when the date is partial or approximate. */
  text: string;
}

/** Every birth, death and marriage with a known year, oldest first. */
export function timeline(tree: Tree): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  for (const p of Object.values(tree.persons)) {
    if (p.hideDeath) continue; // the feed stays quiet about people whose death is hidden
    const b = p.birth?.date;
    if (b?.year !== undefined) {
      out.push({ kind: "birth", year: b.year, month: b.month, day: b.day, personIds: [p.id], place: p.birth?.place, text: b.text });
    }
    const d = p.death?.date;
    if (d?.year !== undefined) {
      out.push({ kind: "death", year: d.year, month: d.month, day: d.day, personIds: [p.id], place: p.death?.place, text: d.text });
    }
  }
  for (const f of Object.values(tree.families)) {
    const m = f.marriage?.date;
    if (m?.year !== undefined) {
      const ids = [f.husbandId, f.wifeId].filter((x): x is string => Boolean(x));
      out.push({ kind: "marriage", year: m.year, month: m.month, day: m.day, personIds: ids, place: f.marriage?.place, text: m.text });
    }
  }
  return out.sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0) || (a.day ?? 0) - (b.day ?? 0));
}

export interface UpcomingDate {
  kind: EventKind | "death-anniversary";
  personIds: string[];
  /** Days from today (0 = today). */
  inDays: number;
  month: number;
  day: number;
  /** Age turned, or years since the event. */
  years?: number;
  /** True when the person is alive and this is their birthday. */
  alive?: boolean;
}

/** Birthdays of living people, plus anniversaries of births, deaths and marriages in the next `windowDays`. */
export function upcomingDates(tree: Tree, today: Date, windowDays = 30): UpcomingDate[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const out: UpcomingDate[] = [];

  const consider = (kind: UpcomingDate["kind"], ids: string[], month?: number, day?: number, year?: number, alive?: boolean) => {
    if (!month || !day) return;
    let next = new Date(start.getFullYear(), month - 1, day);
    if (next < start) next = new Date(start.getFullYear() + 1, month - 1, day);
    const inDays = Math.round((next.getTime() - start.getTime()) / 86400000);
    if (inDays > windowDays) return;
    out.push({ kind, personIds: ids, inDays, month, day, ...(year !== undefined ? { years: next.getFullYear() - year } : {}), ...(alive ? { alive } : {}) });
  };

  for (const p of Object.values(tree.persons)) {
    if (p.hideDeath) continue; // no reminders about a person whose death is hidden
    const b = p.birth?.date;
    if (b && !b.qualifier) consider("birth", [p.id], b.month, b.day, b.year, p.living);
    const d = p.death?.date;
    if (d && !d.qualifier) consider("death-anniversary", [p.id], d.month, d.day, d.year);
  }
  for (const f of Object.values(tree.families)) {
    const m = f.marriage?.date;
    const ids = [f.husbandId, f.wifeId].filter((x): x is string => Boolean(x));
    if (m && !m.qualifier && ids.length) consider("marriage", ids, m.month, m.day, m.year);
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

/** Distinct places with the people connected to them (for the places list). */
export function placeIndex(tree: Tree): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const add = (place: string | undefined, id: string) => {
    if (!place) return;
    const key = place.split(",")[0].trim();
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(id);
  };
  for (const p of Object.values(tree.persons)) {
    add(p.birth?.place, p.id);
    if (!p.hideDeath) add(p.death?.place, p.id);
  }
  return map;
}

/** Deepest number of generations above `id` (the person is generation 1). */
export function ancestorDepth(tree: Tree, id: string, seen = new Set<string>()): number {
  if (seen.has(id)) return 0;
  seen.add(id);
  const p = tree.persons[id];
  if (!p) return 0;
  let best = 0;
  for (const fid of p.parentFamilyIds) {
    const f = tree.families[fid];
    if (!f) continue;
    for (const par of [f.husbandId, f.wifeId]) {
      if (par) best = Math.max(best, ancestorDepth(tree, par, new Set(seen)));
    }
  }
  return best + 1;
}
