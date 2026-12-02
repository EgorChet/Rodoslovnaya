import { parseDate } from "./gedcom.js";
import type { Family, Person, Sex, Tree } from "./types.js";

export interface PersonPatch {
  given?: string;
  surname?: string;
  marriedName?: string;
  sex?: Sex;
  /** Free-text dates as GEDCOM ("12 FEB 1889", "ABT 1869"); empty string clears. */
  birthDate?: string;
  birthPlace?: string;
  deathDate?: string;
  deathPlace?: string;
  /** Mark as deceased even without a date. */
  deceased?: boolean;
  /** Hide death details in the app for this person. */
  hideDeath?: boolean;
  notes?: string[];
}

function nextId(prefix: "I" | "F", existing: string[]): string {
  let max = 0;
  for (const id of existing) {
    const m = id.match(/(\d+)/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `@${prefix}${max + 1}@`;
}

function clone(tree: Tree): Tree {
  return JSON.parse(JSON.stringify(tree)) as Tree;
}

export function patchPerson(tree: Tree, id: string, patch: PersonPatch): Tree {
  const t = clone(tree);
  const p = t.persons[id];
  if (!p) throw new Error("person not found");
  if (patch.given !== undefined) p.given = patch.given.trim();
  if (patch.surname !== undefined) p.surname = patch.surname.trim();
  if (patch.marriedName !== undefined) {
    if (patch.marriedName.trim()) p.marriedName = patch.marriedName.trim();
    else delete p.marriedName;
  }
  if (patch.sex) p.sex = patch.sex;
  if (patch.birthDate !== undefined || patch.birthPlace !== undefined) {
    const ev = { ...(p.birth ?? {}) };
    if (patch.birthDate !== undefined) {
      if (patch.birthDate.trim()) ev.date = parseDate(patch.birthDate);
      else delete ev.date;
    }
    if (patch.birthPlace !== undefined) {
      if (patch.birthPlace.trim()) ev.place = patch.birthPlace.trim();
      else delete ev.place;
    }
    if (ev.date || ev.place) p.birth = ev;
    else delete p.birth;
  }
  if (patch.hideDeath !== undefined) {
    if (patch.hideDeath) p.hideDeath = true;
    else delete p.hideDeath;
  }
  if (patch.deathDate !== undefined || patch.deathPlace !== undefined || patch.deceased !== undefined) {
    const ev = { ...(p.death ?? {}) };
    if (patch.deathDate !== undefined) {
      if (patch.deathDate.trim()) ev.date = parseDate(patch.deathDate);
      else delete ev.date;
    }
    if (patch.deathPlace !== undefined) {
      if (patch.deathPlace.trim()) ev.place = patch.deathPlace.trim();
      else delete ev.place;
    }
    const deceased = patch.deceased ?? Boolean(p.death);
    if (ev.date || ev.place || deceased) {
      p.death = ev;
      p.living = false;
    } else {
      delete p.death;
      p.living = true;
    }
  }
  if (patch.notes) p.notes = patch.notes.map((n) => n.trim()).filter(Boolean);
  t.updatedAt = new Date().toISOString();
  return t;
}

export type Relation = "father" | "mother" | "child" | "spouse";

/** Add a new person linked to `anchorId` as a parent, child or spouse. */
export function addRelative(tree: Tree, anchorId: string, relation: Relation, data: PersonPatch): Tree {
  let t = clone(tree);
  const anchor = t.persons[anchorId];
  if (!anchor) throw new Error("anchor person not found");
  const newId = nextId("I", Object.keys(t.persons));
  const sex: Sex = relation === "father" ? "M" : relation === "mother" ? "F" : data.sex ?? "U";
  const person: Person = {
    id: newId,
    given: "",
    surname: "",
    sex,
    living: true,
    notes: [],
    parentFamilyIds: [],
    spouseFamilyIds: [],
  };
  t.persons[newId] = person;
  t = patchPerson(t, newId, { ...data, sex });
  const np = t.persons[newId];

  const newFamily = (extra: Partial<Family>): Family => {
    const fid = nextId("F", Object.keys(t.families));
    const f: Family = { id: fid, childIds: [], ...extra };
    t.families[fid] = f;
    return f;
  };
  const a = t.persons[anchorId];

  if (relation === "father" || relation === "mother") {
    let fam = a.parentFamilyIds.map((fid) => t.families[fid]).find(Boolean);
    if (!fam) {
      fam = newFamily({});
      fam.childIds.push(anchorId);
      a.parentFamilyIds.push(fam.id);
    }
    if (relation === "father") {
      if (fam.husbandId) throw new Error("father already exists");
      fam.husbandId = newId;
    } else {
      if (fam.wifeId) throw new Error("mother already exists");
      fam.wifeId = newId;
    }
    np.spouseFamilyIds.push(fam.id);
  } else if (relation === "spouse") {
    const fam = newFamily(anchor.sex === "F" ? { wifeId: anchorId, husbandId: newId } : { husbandId: anchorId, wifeId: newId });
    a.spouseFamilyIds.push(fam.id);
    np.spouseFamilyIds.push(fam.id);
  } else {
    // child: use the anchor's first family, or create one
    let fam = a.spouseFamilyIds.map((fid) => t.families[fid]).find(Boolean);
    if (!fam) {
      fam = newFamily(anchor.sex === "F" ? { wifeId: anchorId } : { husbandId: anchorId });
      a.spouseFamilyIds.push(fam.id);
    }
    fam.childIds.push(newId);
    np.parentFamilyIds.push(fam.id);
  }
  t.updatedAt = new Date().toISOString();
  return t;
}
