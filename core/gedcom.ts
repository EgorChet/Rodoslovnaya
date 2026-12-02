import type { Family, FuzzyDate, LifeEvent, Person, Sex, Tree } from "./types.js";

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

/** Parse a GEDCOM date such as "12 FEB 1889", "ABT 1869", "BEF 14 JAN 1980", "BET 1917 AND 1920". */
export function parseDate(raw: string): FuzzyDate {
  const text = raw.trim();
  let rest = text.toUpperCase();
  let qualifier: FuzzyDate["qualifier"];
  const q = rest.match(/^(ABT|ABOUT|EST|CAL|BEF|BEFORE|AFT|AFTER|BET)\s+/);
  if (q) {
    qualifier = q[1].startsWith("ABT") || q[1] === "ABOUT" || q[1] === "EST" || q[1] === "CAL" ? "about"
      : q[1].startsWith("BEF") ? "before"
      : q[1].startsWith("AFT") ? "after"
      : "between";
    rest = rest.slice(q[0].length);
  }
  // "BET 1917 AND 1920": keep the first date, the original text is shown anyway.
  rest = rest.split(/\s+(AND|TO)\s+/)[0];
  const parts = rest.split(/\s+/).filter(Boolean);
  const out: FuzzyDate = { text };
  if (qualifier) out.qualifier = qualifier;
  for (const p of parts) {
    if (/^\d{4}$/.test(p)) out.year = Number(p);
    else if (/^\d{1,2}$/.test(p)) out.day = Number(p);
    else if (MONTHS[p.slice(0, 3)] && /^[A-Z]{3,}$/.test(p)) out.month = MONTHS[p.slice(0, 3)];
  }
  if (out.year === undefined) {
    const y = text.match(/(\d{4})/);
    if (y) out.year = Number(y[1]);
  }
  if (out.day !== undefined && out.month === undefined) delete out.day;
  return out;
}

interface Node {
  level: number;
  tag: string;
  value: string;
  children: Node[];
}

function readLines(text: string): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const rawLine of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s+(.*))?$/);
    if (!m) continue;
    const level = Number(m[1]);
    const xref = m[2];
    // A record "0 @I1@ INDI" is stored as tag INDI with value "@I1@".
    const node: Node = { level, tag: xref ? m[3] : m[3], value: xref ?? (m[4] ?? ""), children: [] };
    if (xref && m[4]) node.value = xref;
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    if (level === 0 || stack.length === 0) {
      roots.push(node);
    } else {
      const parent = stack[stack.length - 1];
      if (node.tag === "CONC") parent.value += m[4] ?? "";
      else if (node.tag === "CONT") parent.value += "\n" + (m[4] ?? "");
      else parent.children.push(node);
    }
    if (node.tag !== "CONC" && node.tag !== "CONT") stack.push(node);
  }
  return roots;
}

function child(n: Node, tag: string): Node | undefined {
  return n.children.find((c) => c.tag === tag);
}
function childValue(n: Node, tag: string): string | undefined {
  return child(n, tag)?.value || undefined;
}

function lifeEvent(n: Node, tag: string): LifeEvent | undefined {
  const e = child(n, tag);
  if (!e) return undefined;
  const date = childValue(e, "DATE");
  const place = childValue(e, "PLAC");
  if (!date && !place) return { };
  const out: LifeEvent = {};
  if (date) out.date = parseDate(date);
  if (place) out.place = place;
  return out;
}

function cleanName(s: string): string {
  return s.replace(/\//g, " ").replace(/\s+/g, " ").trim();
}

const MAX_AGE = 110;

/** Parse a GEDCOM 5.5 file into a Tree. */
export function parseGedcom(text: string, now = new Date()): Tree {
  const roots = readLines(text);
  const persons: Record<string, Person> = {};
  const families: Record<string, Family> = {};

  for (const n of roots) {
    if (n.tag === "INDI") {
      const id = n.value;
      const nameNode = child(n, "NAME");
      let given = nameNode ? childValue(nameNode, "GIVN") ?? "" : "";
      let surname = nameNode ? childValue(nameNode, "SURN") ?? "" : "";
      if (nameNode && (!given || !surname)) {
        const m = nameNode.value.match(/^([^/]*)\/([^/]*)\/?/);
        if (m) {
          given = given || cleanName(m[1]);
          surname = surname || cleanName(m[2]);
        } else if (!given) {
          given = cleanName(nameNode.value);
        }
      }
      const sexRaw = childValue(n, "SEX");
      const sex: Sex = sexRaw === "M" || sexRaw === "F" ? sexRaw : "U";
      const birth = lifeEvent(n, "BIRT");
      const deathNode = child(n, "DEAT");
      const death = deathNode ? lifeEvent(n, "DEAT") ?? {} : undefined;
      const notes = n.children.filter((c) => c.tag === "NOTE" && c.value.trim()).map((c) => c.value.trim());
      const birthYear = birth?.date?.year;
      const living = !deathNode && (birthYear === undefined || now.getFullYear() - birthYear < MAX_AGE);
      const marriedName = nameNode ? childValue(nameNode, "_MARNM") : undefined;
      persons[id] = {
        id,
        given: cleanName(given),
        surname: cleanName(surname),
        ...(marriedName ? { marriedName: cleanName(marriedName) } : {}),
        sex,
        ...(birth && (birth.date || birth.place) ? { birth } : {}),
        ...(death ? { death } : {}),
        living,
        notes,
        parentFamilyIds: n.children.filter((c) => c.tag === "FAMC").map((c) => c.value),
        spouseFamilyIds: n.children.filter((c) => c.tag === "FAMS").map((c) => c.value),
      };
    } else if (n.tag === "FAM") {
      const id = n.value;
      const marr = lifeEvent(n, "MARR");
      families[id] = {
        id,
        husbandId: childValue(n, "HUSB"),
        wifeId: childValue(n, "WIFE"),
        childIds: n.children.filter((c) => c.tag === "CHIL").map((c) => c.value),
        ...(marr && (marr.date || marr.place) ? { marriage: marr } : {}),
      };
    }
  }

  // Drop dangling references so the rest of the code can trust ids.
  for (const f of Object.values(families)) {
    if (f.husbandId && !persons[f.husbandId]) delete f.husbandId;
    if (f.wifeId && !persons[f.wifeId]) delete f.wifeId;
    f.childIds = f.childIds.filter((c) => persons[c]);
  }
  for (const p of Object.values(persons)) {
    p.parentFamilyIds = p.parentFamilyIds.filter((f) => families[f]);
    p.spouseFamilyIds = p.spouseFamilyIds.filter((f) => families[f]);
  }

  return { persons, families, updatedAt: now.toISOString() };
}
