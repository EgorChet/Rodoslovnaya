import assert from "node:assert/strict";
import test from "node:test";
import { parseGedcom, parseDate } from "../gedcom.js";
import { kinship } from "../kinship.js";
import { lifeSpan } from "../graph.js";
import { branchViolation } from "../branch.js";
import type { Tree } from "../types.js";

// A tiny made-up family: Me (Anna) <- Father (Boris) <- Grandfather (Viktor) <- Great-grandfather (Pavel).
// Viktor's brother Oleg has a son Igor, who has a son Denis (a third cousin of Anna's generation is checked below).
const SAMPLE = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Anna /Test/
2 GIVN Anna
2 SURN Test
1 SEX F
1 BIRT
2 DATE 4 APR 1990
2 PLAC Moscow
1 FAMC @F1@
0 @I2@ INDI
1 NAME Boris /Test/
2 GIVN Boris
2 SURN Test
1 SEX M
1 BIRT
2 DATE ABT 1960
1 FAMC @F2@
1 FAMS @F1@
0 @I3@ INDI
1 NAME Viktor /Test/
2 GIVN Viktor
2 SURN Test
1 SEX M
1 BIRT
2 DATE 1 FEB 1930
1 DEAT
2 DATE 2003
1 FAMC @F3@
1 FAMS @F2@
0 @I4@ INDI
1 NAME Pavel /Test/
2 GIVN Pavel
2 SURN Test
1 SEX M
1 DEAT Y
1 FAMS @F3@
0 @I5@ INDI
1 NAME Oleg /Test/
2 GIVN Oleg
2 SURN Test
1 SEX M
1 DEAT Y
1 FAMC @F3@
1 FAMS @F4@
0 @I6@ INDI
1 NAME Igor /Test/
2 GIVN Igor
2 SURN Test
1 SEX M
1 FAMC @F4@
1 FAMS @F5@
0 @I7@ INDI
1 NAME Denis /Test/
2 GIVN Denis
2 SURN Test
1 SEX M
1 FAMC @F5@
0 @I8@ INDI
1 NAME Maria /Other/
2 GIVN Maria
2 SURN Other
1 SEX F
1 FAMS @F2@
0 @F1@ FAM
1 HUSB @I2@
1 CHIL @I1@
0 @F2@ FAM
1 HUSB @I3@
1 WIFE @I8@
1 CHIL @I2@
0 @F3@ FAM
1 HUSB @I4@
1 CHIL @I3@
1 CHIL @I5@
0 @F4@ FAM
1 HUSB @I5@
1 CHIL @I6@
0 @F5@ FAM
1 HUSB @I6@
1 CHIL @I7@
0 TRLR
`;

test("parseDate handles qualifiers and partial dates", () => {
  assert.deepEqual(parseDate("12 FEB 1889"), { text: "12 FEB 1889", year: 1889, month: 2, day: 12 });
  assert.equal(parseDate("ABT 1869").qualifier, "about");
  assert.equal(parseDate("BEF 14 JAN 1980").year, 1980);
  assert.equal(parseDate("BET 1917 AND 1920").year, 1917);
  assert.equal(parseDate("1960-е").year, 1960);
});

test("parseGedcom reads persons, families and living flag", () => {
  const t = parseGedcom(SAMPLE, new Date("2026-12-02"));
  assert.equal(Object.keys(t.persons).length, 8);
  assert.equal(Object.keys(t.families).length, 5);
  assert.equal(t.persons["@I1@"].living, true);
  assert.equal(t.persons["@I4@"].living, false);
  assert.equal(t.persons["@I3@"].death?.date?.year, 2003);
  assert.equal(lifeSpan(t.persons["@I3@"]), "1930 – 2003");
});

test("kinship in Russian", () => {
  const t = parseGedcom(SAMPLE, new Date("2026-12-02"));
  const me = "@I1@";
  assert.equal(kinship(t, me, "@I2@").label, "отец");
  assert.equal(kinship(t, me, "@I3@").label, "дедушка");
  assert.equal(kinship(t, me, "@I4@").label, "прадедушка");
  assert.equal(kinship(t, me, "@I5@").label, "двоюродный дедушка");
  // Igor is a first cousin of Anna's father: двоюродный дядя.
  assert.equal(kinship(t, me, "@I6@").label, "двоюродный дядя");
  // Denis shares great-grandfather Pavel with Anna: троюродный брат.
  assert.equal(kinship(t, me, "@I7@").label, "троюродный брат");
  // Maria is Viktor's wife and Boris's mother: Anna's grandmother.
  assert.equal(kinship(t, me, "@I8@").label, "бабушка");
  // Viktor's wife seen from Boris: his mother.
  assert.equal(kinship(t, "@I2@", "@I8@").label, "мать");
  assert.equal(kinship(t, "@I3@", "@I1@").label, "внучка");
});

test("hideDeath hides years, death events and reminders", async () => {
  const { timeline, upcomingDates } = await import("../events.js");
  const t = parseGedcom("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE 5 MAR 1990\n1 DEAT\n2 DATE 7 APR 2008\n0 TRLR\n");
  const p = t.persons["@I1@"];
  assert.equal(lifeSpan(p), "1990 – 2008");
  p.hideDeath = true;
  assert.equal(lifeSpan(p), "1990");
  assert.equal(timeline(t).length, 0);
  assert.equal(upcomingDates(t, new Date(2026, 2, 1), 400).length, 0);
});

test("mergePersons joins a duplicated couple and keeps every child", async () => {
  const { mergePersons } = await import("../edit.js");
  const { childrenOf, parentsOf } = await import("../graph.js");
  const t = parseGedcom(
    [
      "0 HEAD", "1 CHAR UTF-8",
      "0 @I1@ INDI", "1 NAME Lev /Z/", "1 SEX M", "1 BIRT", "2 DATE 1912", "1 FAMS @F1@", "1 FAMC @F9@",
      "0 @I2@ INDI", "1 NAME Lev /Z/", "1 SEX M", "1 FAMS @F2@", "1 FAMC @F8@",
      "0 @I3@ INDI", "1 NAME Marta /L/", "1 SEX F", "1 FAMS @F1@", "1 FAMS @F2@",
      "0 @I4@ INDI", "1 NAME Galina /Z/", "1 SEX F", "1 FAMC @F1@",
      "0 @I5@ INDI", "1 NAME Natalya /Z/", "1 SEX F", "1 FAMC @F2@",
      "0 @I6@ INDI", "1 NAME Nikolay /Z/", "1 SEX M", "1 FAMS @F9@",
      "0 @I7@ INDI", "1 NAME Nikolay /Z/", "1 SEX M", "1 FAMS @F8@",
      "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I3@", "1 CHIL @I4@",
      "0 @F2@ FAM", "1 HUSB @I2@", "1 WIFE @I3@", "1 CHIL @I5@",
      "0 @F9@ FAM", "1 HUSB @I6@", "1 CHIL @I1@",
      "0 @F8@ FAM", "1 HUSB @I7@", "1 CHIL @I2@",
      "0 TRLR", "",
    ].join("\n"),
  );
  let m = mergePersons(t, "@I1@", "@I2@");
  m = mergePersons(m, "@I6@", "@I7@");
  assert.equal(Object.keys(m.persons).length, 5);
  assert.equal(Object.keys(m.families).length, 2);
  assert.deepEqual(childrenOf(m, "@I1@").sort(), ["@I4@", "@I5@"]);
  assert.deepEqual(parentsOf(m, "@I5@").sort(), ["@I1@", "@I3@"]);
  assert.deepEqual(parentsOf(m, "@I1@"), ["@I6@"]);
});

test("deletePerson removes the person and cleans up empty families", async () => {
  const { deletePerson } = await import("../edit.js");
  const { childrenOf, parentsOf } = await import("../graph.js");
  const t = parseGedcom(
    ["0 HEAD", "1 CHAR UTF-8",
     "0 @I1@ INDI", "1 NAME A /X/", "1 SEX M", "1 FAMS @F1@",
     "0 @I2@ INDI", "1 NAME B /X/", "1 SEX M", "1 FAMC @F1@",
     "0 @F1@ FAM", "1 HUSB @I1@", "1 CHIL @I2@", "0 TRLR", ""].join("\n"),
  );
  const d = deletePerson(t, "@I1@");
  assert.equal(Object.keys(d.persons).length, 1);
  assert.equal(Object.keys(d.families).length, 0);
  assert.deepEqual(parentsOf(d, "@I2@"), []);
  assert.deepEqual(childrenOf(d, "@I2@"), []);
});

test("marriage date can be given when adding a spouse and changed later", async () => {
  const { addRelative, setMarriage } = await import("../edit.js");
  const t = parseGedcom("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME A /B/\n1 SEX M\n0 TRLR\n");
  const t2 = addRelative(t, "@I1@", "spouse", { given: "C", surname: "D", sex: "F", marriageDate: "7 MAY 1888", marriagePlace: "Ладыжино" });
  const fam = Object.values(t2.families)[0];
  assert.equal(fam.marriage?.date?.year, 1888);
  assert.equal(fam.marriage?.place, "Ладыжино");
  const [a, b] = [fam.husbandId!, fam.wifeId!];
  const t3 = setMarriage(t2, a, b, { date: "ABT 1890" });
  assert.equal(Object.values(t3.families)[0].marriage?.date?.qualifier, "about");
  assert.throws(() => setMarriage(t3, a, a, {}));
});

test("diffTrees records only what changed and applyBefore undoes it", async () => {
  const { diffTrees, applyBefore } = await import("../history.js");
  const { addRelative, patchPerson } = await import("../edit.js");
  const t = parseGedcom("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME A /B/\n1 SEX M\n0 TRLR\n");
  assert.equal(diffTrees(t, t), null);
  const t2 = patchPerson(t, "@I1@", { given: "Aa" });
  const c1 = diffTrees(t, t2)!;
  assert.deepEqual(Object.keys(c1.before), ["p:@I1@"]);
  assert.equal(applyBefore(t2, c1).persons["@I1@"].given, "A");
  const t3 = addRelative(t2, "@I1@", "child", { given: "Kid", surname: "B" });
  const c2 = diffTrees(t2, t3)!;
  const back = applyBefore(t3, c2);
  assert.equal(Object.keys(back.persons).length, 1);
  assert.equal(Object.keys(back.families).length, 0);
});

test("a child can be added to the chosen marriage and divorce is remembered", async () => {
  const { addRelative, setMarriage } = await import("../edit.js");
  const { isDivorced, childrenOf } = await import("../graph.js");
  let t = parseGedcom("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Dad /X/\n1 SEX M\n0 TRLR\n");
  t = addRelative(t, "@I1@", "spouse", { given: "First", surname: "Wife", sex: "F", divorced: true });
  t = addRelative(t, "@I1@", "spouse", { given: "Second", surname: "Wife", sex: "F" });
  const [w1, w2] = Object.values(t.persons).filter((p) => p.id !== "@I1@").map((p) => p.id);
  t = addRelative(t, "@I1@", "child", { given: "Varvara", surname: "X", withSpouseId: w1 });
  t = addRelative(t, "@I1@", "child", { given: "Alisa", surname: "X", withSpouseId: w2 });
  const kids = (w: string) => childrenOf(t, w).map((c) => t.persons[c].given);
  assert.deepEqual(kids(w1), ["Varvara"]);
  assert.deepEqual(kids(w2), ["Alisa"]);
  assert.equal(isDivorced(t, "@I1@", w1), true);
  assert.equal(isDivorced(t, "@I1@", w2), false);
  t = setMarriage(t, "@I1@", w2, { divorced: true });
  assert.equal(isDivorced(t, "@I1@", w2), true);
});

test("a main photo can be set and removed", async () => {
  const { patchPerson } = await import("../edit.js");
  const t = parseGedcom("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME A /B/\n0 TRLR\n");
  const t2 = patchPerson(t, "@I1@", { avatar: "p/x-t.jpg" });
  assert.equal(t2.persons["@I1@"].avatar, "p/x-t.jpg");
  assert.equal(patchPerson(t2, "@I1@", { avatar: "" }).persons["@I1@"].avatar, undefined);
});

import { buildQuestions, distances } from "../quiz.js";

test("quiz: closest relatives are asked first, answers remove questions", () => {
  const t = parseGedcom(SAMPLE, new Date("2026-01-01"));
  const me = Object.values(t.persons).find((p) => p.given === "Anna")!.id;
  const d = distances(t, me);
  assert.equal(d.get(me), 0);
  const qs = buildQuestions(t, me, new Date("2026-01-01"));
  // distances never decrease along the list
  for (let i = 1; i < qs.length; i++) assert.ok(qs[i].dist >= qs[i - 1].dist);
  // Boris (father, distance 1) has a birth date given as "about 1960", so no birth question for him
  assert.ok(!qs.some((q) => q.type === "birth" && t.persons[q.personId].given === "Boris"));
  // every key is unique
  assert.equal(new Set(qs.map((q) => q.key)).size, qs.length);
});

import { suggestPlaces } from "../quiz.js";
test("quiz: place suggestions come from the person's own relatives first", () => {
  const t = parseGedcom(SAMPLE, new Date("2026-01-01"));
  const anna = Object.values(t.persons).find((p) => p.given === "Anna")!;
  // far-away relative with a different place must rank below the close family's place
  const boris = Object.values(t.persons).find((p) => p.given === "Boris")!;
  boris.birth = { ...(boris.birth ?? {}), place: "Syktyvkar" };
  const s = suggestPlaces(t, anna.id, 3);
  assert.equal(s[0], "Syktyvkar");
});

import { addRelative } from "../edit.js";
test("quiz: a former spouse's family is not followed, a current spouse's is farther away", () => {
  let t = parseGedcom(SAMPLE, new Date("2026-01-01"));
  const anna = Object.values(t.persons).find((p) => p.given === "Anna")!.id;
  t = addRelative(t, anna, "spouse", { given: "Ex", surname: "Z", divorced: true });
  const ex = Object.values(t.persons).find((p) => p.given === "Ex")!.id;
  t = addRelative(t, ex, "father", { given: "ExFather" });
  t = addRelative(t, anna, "spouse", { given: "Now", surname: "Y" });
  const now = Object.values(t.persons).find((p) => p.given === "Now")!.id;
  t = addRelative(t, now, "father", { given: "NowFather" });
  const d = distances(t, anna);
  assert.ok(!d.has(Object.values(t.persons).find((p) => p.given === "ExFather")!.id));
  assert.equal(d.get(Object.values(t.persons).find((p) => p.given === "NowFather")!.id), 4);
  const qs = buildQuestions(t, anna, new Date("2026-01-01"));
  assert.ok(!qs.some((q) => q.personId === ex));
});

import { genitive } from "../kinship.js";
test("kinship phrases go into the genitive", () => {
  assert.equal(genitive("внук"), "внука");
  assert.equal(genitive("двоюродная сестра"), "двоюродной сестры");
  assert.equal(genitive("прадедушка"), "прадедушки");
  assert.equal(genitive("мать"), "матери");
  assert.equal(genitive("тётя"), "тёти");
  assert.equal(genitive("отец"), "отца");
  assert.equal(genitive("дядя"), "дяди");
});

test("branch editor may change only the branch", () => {
  const person = (id: string, famc?: string, fams: string[] = []) => ({ id, given: id, surname: "", sex: "U", living: true, notes: [], parentFamilyIds: famc ? [famc] : [], spouseFamilyIds: fams }) as never;
  const tree: Tree = {
    persons: { R: person("R", undefined, ["F1"]), H: person("H", undefined, ["F1"]), K: person("K", "F1", ["F2"]), W: person("W", undefined, ["F2"]), O: person("O") },
    families: { F1: { id: "F1", husbandId: "H", wifeId: "R", childIds: ["K"] }, F2: { id: "F2", husbandId: "K", wifeId: "W", childIds: [] } },
    updatedAt: "",
  } as never;
  const edit = (f: (t: Tree) => void) => { const t = JSON.parse(JSON.stringify(tree)) as Tree; f(t); return branchViolation(tree, t, "R"); };
  assert.equal(edit((t) => (t.persons.K.given = "x")), null); // descendant
  assert.equal(edit((t) => (t.persons.W.given = "x")), null); // spouse of a descendant
  assert.equal(edit((t) => (t.persons.O.given = "x")), "person"); // outsider
  assert.equal(edit((t) => { t.persons.N = person("N", "F2"); t.families.F2.childIds.push("N"); }), null); // new child
  assert.equal(edit((t) => { t.families.F2.childIds.push("O"); }), "family"); // pulling an outsider in
  assert.equal(edit((t) => { delete t.persons.O; }), "person");
});
