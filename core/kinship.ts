import { ancestorDistances, isDivorced, spousesOf } from "./graph.js";
import type { Sex, Tree } from "./types.js";

/** Russian kinship term for a person of the given sex. */
function g(sex: Sex, m: string, f: string, u = `${m}/${f}`): string {
  return sex === "M" ? m : sex === "F" ? f : u;
}

function pra(n: number): string {
  return n > 0 ? "пра".repeat(n) : "";
}

const COUSIN = ["", "двоюродный", "троюродный", "четвероюродный", "пятиюродный", "шестиюродный", "семиюродный"];

function cousinPrefix(k: number): string {
  return COUSIN[k] ?? `${k + 1}-юродный`;
}

/** Blood relation described as steps up to a common ancestor (a) and down to the person (b). */
function bloodLabel(a: number, b: number, sex: Sex): string {
  if (a === 0 && b === 0) return "это вы";
  if (a === 0) {
    // the person is my descendant
    if (b === 1) return g(sex, "сын", "дочь");
    return `${pra(b - 2)}${g(sex, "внук", "внучка")}`;
  }
  if (b === 0) {
    // the person is my ancestor
    if (a === 1) return g(sex, "отец", "мать");
    return `${pra(a - 2)}${g(sex, "дедушка", "бабушка")}`;
  }
  if (a === 1 && b === 1) return g(sex, "брат", "сестра");
  if (b === 1) {
    // uncle, great-uncle...
    if (a === 2) return g(sex, "дядя", "тётя");
    // brother of a grandparent: двоюродный дедушка; of a great-grandparent: двоюродный прадедушка
    return `${g(sex, "двоюродный", "двоюродная")} ${pra(a - 3)}${g(sex, "дедушка", "бабушка")}`;
  }
  if (a === 1) {
    // nephew, great-nephew...
    if (b === 2) return g(sex, "племянник", "племянница");
    return `${pra(b - 3)}${g(sex, "внучатый племянник", "внучатая племянница")}`;
  }
  // cousins
  const k = Math.min(a, b) - 1;
  const diff = a - b;
  const pref = cousinPrefix(k);
  const fem = sex === "F";
  const adj = (m: string, f: string) => (fem ? f : m);
  const p = pref ? adj(pref, pref.replace(/ый$/, "ая")) : "";
  if (diff === 0) return `${p} ${g(sex, "брат", "сестра")}`.trim();
  if (diff === 1) return `${p} ${g(sex, "дядя", "тётя")}`.trim();
  if (diff === -1) return `${p} ${g(sex, "племянник", "племянница")}`.trim();
  if (diff > 0) return `${p} ${pra(diff - 2)}${g(sex, "дедушка", "бабушка")}`.trim();
  return `${p} ${g(sex, "внучатый племянник", "внучатая племянница")}`.trim();
}

export interface Kinship {
  /** Short Russian label: "прадедушка", "четвероюродный брат". */
  label: string;
  /** True when the person is a blood relative of the root. */
  blood: boolean;
}

/** Blood-relative steps: smallest (a, b) over all common ancestors, or undefined. */
function bloodSteps(tree: Tree, rootId: string, personId: string): { a: number; b: number } | undefined {
  const up = ancestorDistances(tree, rootId);
  const other = ancestorDistances(tree, personId);
  let best: { a: number; b: number } | undefined;
  for (const [anc, a] of up) {
    const b = other.get(anc);
    if (b === undefined) continue;
    if (!best || a + b < best.a + best.b) best = { a, b };
  }
  return best;
}

/** What `personId` is to `rootId`, in Russian. */
/** Put a kinship phrase into the genitive: "внук" -> "внука", "двоюродная сестра" -> "двоюродной сестры". */
export function genitive(phrase: string): string {
  const irregular: Record<string, string> = { отец: "отца", мать: "матери", дочь: "дочери", прадочь: "прадочери" };
  return phrase
    .split(" ")
    .map((w) => {
      const base = w.replace(/^(пра)+/, "");
      const prefix = w.slice(0, w.length - base.length);
      if (irregular[base]) return prefix + irregular[base];
      if (/(ый|ой|ий)$/.test(w)) return w.replace(/(ый|ой|ий)$/, "ого");
      if (/ая$/.test(w)) return w.replace(/ая$/, "ой");
      if (/яя$/.test(w)) return w.replace(/яя$/, "ей");
      if (/[гкхжчшщ]а$/.test(w)) return w.replace(/а$/, "и");
      if (/а$/.test(w)) return w.replace(/а$/, "ы");
      if (/я$/.test(w)) return w.replace(/я$/, "и");
      if (/ь$/.test(w)) return w.replace(/ь$/, "я");
      if (/[бвгджзйклмнпрстфхцчшщ]$/.test(w)) return w + "а";
      return w;
    })
    .join(" ");
}

export function kinship(tree: Tree, rootId: string, personId: string): Kinship {
  const person = tree.persons[personId];
  if (!person || !tree.persons[rootId]) return { label: "", blood: false };
  if (rootId === personId) return { label: "это вы", blood: true };

  const steps = bloodSteps(tree, rootId, personId);
  if (steps) return { label: bloodLabel(steps.a, steps.b, person.sex), blood: true };

  // Spouse of me.
  if (spousesOf(tree, rootId).includes(personId)) {
    const ex = isDivorced(tree, rootId, personId) ? g(person.sex, "бывший ", "бывшая ", "бывший(ая) ") : "";
    return { label: `${ex}${g(person.sex, "муж", "жена", "супруг(а)")}`, blood: false };
  }
  // Spouse of a blood relative: "жена брата", "муж тёти".
  for (const sp of spousesOf(tree, personId)) {
    const s = bloodSteps(tree, rootId, sp);
    if (s && tree.persons[sp]) {
      const rel = bloodLabel(s.a, s.b, tree.persons[sp].sex);
      const ex = isDivorced(tree, personId, sp) ? g(person.sex, "бывший ", "бывшая ", "бывший(ая) ") : "";
      return { label: `${ex}${g(person.sex, "муж", "жена", "супруг(а)")} ${genitive(rel)}`, blood: false };
    }
  }
  // Spouse of me has blood relatives: "родственник жены".
  for (const mySp of spousesOf(tree, rootId)) {
    const s = bloodSteps(tree, mySp, personId);
    if (s) {
      return { label: `${bloodLabel(s.a, s.b, person.sex)} ${g(tree.persons[mySp].sex, "мужа", "жены")}`, blood: false };
    }
  }
  return { label: "", blood: false };
}
