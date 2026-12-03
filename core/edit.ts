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
  /** Only when adding a spouse: date and place of the marriage. */
  marriageDate?: string;
  marriagePlace?: string;
  /** Only when adding a spouse: they are divorced. */
  divorced?: boolean;
  /** Only when adding a child: the other parent (a spouse of the anchor), or "none" when unknown. Default: first marriage. */
  withSpouseId?: string;
  /** Main photo (storage path of the small version); empty string removes it. */
  avatar?: string;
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
  if (patch.avatar !== undefined) {
    if (patch.avatar) p.avatar = patch.avatar;
    else delete p.avatar;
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
    if (data.divorced) fam.divorced = true;
    if (data.marriageDate?.trim() || data.marriagePlace?.trim()) {
      fam.marriage = {};
      if (data.marriageDate?.trim()) fam.marriage.date = parseDate(data.marriageDate);
      if (data.marriagePlace?.trim()) fam.marriage.place = data.marriagePlace.trim();
    }
  } else {
    // child: use the marriage with the chosen partner, else the first one, else create one
    const fams = a.spouseFamilyIds.map((fid) => t.families[fid]).filter(Boolean);
    const partnerOf = (f: Family) => (f.husbandId === anchorId ? f.wifeId : f.husbandId);
    let fam: Family | undefined;
    if (data.withSpouseId === "none") fam = fams.find((f) => !partnerOf(f));
    else if (data.withSpouseId) fam = fams.find((f) => partnerOf(f) === data.withSpouseId);
    else fam = fams[0];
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

/**
 * Merge a duplicate person (`dropId`) into `keepId`: relatives and families move to `keepId`, missing details
 * are filled in from the duplicate, then families that became identical couples are joined into one.
 */
export function mergePersons(tree: Tree, keepId: string, dropId: string): Tree {
  if (keepId === dropId) throw new Error("cannot merge a person with themselves");
  const t = clone(tree);
  const keep = t.persons[keepId];
  const drop = t.persons[dropId];
  if (!keep || !drop) throw new Error("person not found");

  // 1) Fill gaps in the kept record from the duplicate.
  keep.birth ??= drop.birth;
  keep.death ??= drop.death;
  if (keep.birth && drop.birth) {
    keep.birth.date ??= drop.birth.date;
    keep.birth.place ??= drop.birth.place;
  }
  if (keep.death && drop.death) {
    keep.death.date ??= drop.death.date;
    keep.death.place ??= drop.death.place;
  }
  if (!keep.marriedName && drop.marriedName) keep.marriedName = drop.marriedName;
  if (keep.sex === "U") keep.sex = drop.sex;
  if (drop.hideDeath) keep.hideDeath = true;
  for (const n of drop.notes) if (!keep.notes.includes(n)) keep.notes.push(n);

  // 2) Point every family at the kept person.
  for (const f of Object.values(t.families)) {
    if (f.husbandId === dropId) f.husbandId = keepId;
    if (f.wifeId === dropId) f.wifeId = keepId;
    f.childIds = [...new Set(f.childIds.map((c) => (c === dropId ? keepId : c)))];
  }
  keep.parentFamilyIds = [...new Set([...keep.parentFamilyIds, ...drop.parentFamilyIds])];
  keep.spouseFamilyIds = [...new Set([...keep.spouseFamilyIds, ...drop.spouseFamilyIds])];
  delete t.persons[dropId];
  if (t.rootId === dropId) t.rootId = keepId;

  // 3) Join families that are now the same couple (repeat: a join can create another match).
  const joinOnce = (): boolean => {
    const fams = Object.values(t.families);
    for (let i = 0; i < fams.length; i++) {
      for (let j = i + 1; j < fams.length; j++) {
        const a = fams[i];
        const b = fams[j];
        const same = a.husbandId === b.husbandId && a.wifeId === b.wifeId && Boolean(a.husbandId || a.wifeId);
        if (!same) continue;
        a.childIds = [...new Set([...a.childIds, ...b.childIds])];
        a.marriage ??= b.marriage;
        for (const p of Object.values(t.persons)) {
          p.parentFamilyIds = [...new Set(p.parentFamilyIds.map((x) => (x === b.id ? a.id : x)))];
          p.spouseFamilyIds = [...new Set(p.spouseFamilyIds.map((x) => (x === b.id ? a.id : x)))];
        }
        delete t.families[b.id];
        return true;
      }
    }
    return false;
  };
  while (joinOnce());
  return t;
}

/** Remove a person. Families left without any parent, or with a single parent and no children, are removed too. */
export function deletePerson(tree: Tree, id: string): Tree {
  const t = clone(tree);
  if (!t.persons[id]) throw new Error("person not found");
  if (t.rootId === id) throw new Error("cannot delete the person the tree is centred on");
  delete t.persons[id];
  for (const f of Object.values(t.families)) {
    if (f.husbandId === id) delete f.husbandId;
    if (f.wifeId === id) delete f.wifeId;
    f.childIds = f.childIds.filter((c) => c !== id);
    const parents = [f.husbandId, f.wifeId].filter(Boolean).length;
    if (parents === 0 || (parents === 1 && f.childIds.length === 0)) delete t.families[f.id];
  }
  for (const p of Object.values(t.persons)) {
    p.parentFamilyIds = p.parentFamilyIds.filter((x) => t.families[x]);
    p.spouseFamilyIds = p.spouseFamilyIds.filter((x) => t.families[x]);
  }
  return t;
}

/** Set (or clear) the date and place of the marriage between two people who are already a couple. */
export function setMarriage(tree: Tree, aId: string, bId: string, data: { date?: string; place?: string; divorced?: boolean }): Tree {
  const t = clone(tree);
  const fam = Object.values(t.families).find(
    (f) => (f.husbandId === aId && f.wifeId === bId) || (f.husbandId === bId && f.wifeId === aId),
  );
  if (!fam) throw new Error("these two people are not a couple");
  const ev: NonNullable<Family["marriage"]> = {};
  if (data.date?.trim()) ev.date = parseDate(data.date);
  if (data.place?.trim()) ev.place = data.place.trim();
  if (ev.date || ev.place) fam.marriage = ev;
  else delete fam.marriage;
  if (data.divorced) fam.divorced = true;
  else delete fam.divorced;
  t.updatedAt = new Date().toISOString();
  return t;
}
