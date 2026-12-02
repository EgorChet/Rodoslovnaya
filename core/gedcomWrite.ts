import type { FuzzyDate, LifeEvent, Person, Tree } from "./types.js";

const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Render a date back to GEDCOM. The original text is used when the date was not edited. */
export function formatDate(d: FuzzyDate): string {
  if (d.text && d.year === undefined) return d.text;
  const parts: string[] = [];
  if (d.day && d.month) parts.push(String(d.day));
  if (d.month) parts.push(MONTH_NAMES[d.month - 1]);
  if (d.year !== undefined) parts.push(String(d.year));
  const body = parts.join(" ");
  if (!body) return d.text;
  const q = d.qualifier === "about" ? "ABT " : d.qualifier === "before" ? "BEF " : d.qualifier === "after" ? "AFT " : "";
  // "between" has no single value: keep the original text.
  return d.qualifier === "between" && d.text ? d.text : q + body;
}

function eventLines(tag: string, e: LifeEvent | undefined, level = 1): string[] {
  if (!e) return [];
  const out = [`${level} ${tag}`];
  if (e.date) out.push(`${level + 1} DATE ${formatDate(e.date)}`);
  if (e.place) out.push(`${level + 1} PLAC ${e.place}`);
  return out;
}

function noteLines(text: string): string[] {
  const [first, ...rest] = text.split("\n");
  return [`1 NOTE ${first}`, ...rest.map((l) => `2 CONT ${l}`)];
}

function personLines(p: Person): string[] {
  const out = [`0 ${p.id} INDI`];
  out.push(`1 NAME ${p.given} /${p.surname}/`);
  if (p.given) out.push(`2 GIVN ${p.given}`);
  if (p.surname) out.push(`2 SURN ${p.surname}`);
  if (p.marriedName) out.push(`2 _MARNM ${p.marriedName}`);
  if (p.sex !== "U") out.push(`1 SEX ${p.sex}`);
  out.push(...eventLines("BIRT", p.birth));
  if (p.death) {
    const lines = eventLines("DEAT", p.death);
    out.push(...(lines.length > 1 ? lines : ["1 DEAT Y"]));
  }
  for (const n of p.notes) out.push(...noteLines(n));
  for (const f of p.parentFamilyIds) out.push(`1 FAMC ${f}`);
  for (const f of p.spouseFamilyIds) out.push(`1 FAMS ${f}`);
  return out;
}

/** Serialize the tree as GEDCOM 5.5.1 (UTF-8). */
export function writeGedcom(tree: Tree): string {
  const lines = ["0 HEAD", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 SOUR RODOSLOVNAYA"];
  for (const p of Object.values(tree.persons)) lines.push(...personLines(p));
  for (const f of Object.values(tree.families)) {
    lines.push(`0 ${f.id} FAM`);
    if (f.husbandId) lines.push(`1 HUSB ${f.husbandId}`);
    if (f.wifeId) lines.push(`1 WIFE ${f.wifeId}`);
    for (const c of f.childIds) lines.push(`1 CHIL ${c}`);
    lines.push(...eventLines("MARR", f.marriage));
  }
  lines.push("0 TRLR");
  return lines.join("\n") + "\n";
}
