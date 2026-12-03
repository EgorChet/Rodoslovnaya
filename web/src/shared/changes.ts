import type { Family, Person } from "@core/types";
import { dateRu } from "./format";

/** Turn the saved before/after records of one history entry into short lines a grandmother can read. */
const nm = (p: Person | null | undefined) => (p ? `${p.given} ${p.surname}`.trim() || "без имени" : "");
const show = (v: string) => (v ? v : "пусто");

function diffPerson(b: Person, a: Person): string[] {
  const out: string[] = [];
  const line = (label: string, x: string, y: string) => x !== y && out.push(`${label}: ${show(x)} → ${show(y)}`);
  line("Имя", b.given, a.given);
  line("Фамилия", b.surname, a.surname);
  line("Фамилия в браке", b.marriedName ?? "", a.marriedName ?? "");
  line("Дата рождения", dateRu(b.birth?.date), dateRu(a.birth?.date));
  line("Место рождения", b.birth?.place ?? "", a.birth?.place ?? "");
  line("Дата смерти", dateRu(b.death?.date), dateRu(a.death?.date));
  line("Место смерти", b.death?.place ?? "", a.death?.place ?? "");
  if (Boolean(b.death) !== Boolean(a.death)) out.push(a.death ? "Отмечен(а) как умерший(ая)" : "Отмечен(а) как живой(ая)");
  line("Пол", b.sex, a.sex);
  if ((b.avatar ?? "") !== (a.avatar ?? "")) out.push(a.avatar ? "Новое фото профиля" : "Фото профиля убрано");
  if (JSON.stringify(b.notes) !== JSON.stringify(a.notes)) out.push("Изменены заметки");
  return out;
}

function diffFamily(b: Family, a: Family): string[] {
  const out: string[] = [];
  const m = (f: Family) => [dateRu(f.marriage?.date), f.marriage?.place].filter(Boolean).join(", ");
  if (m(b) !== m(a)) out.push(`Свадьба: ${show(m(b))} → ${show(m(a))}`);
  if (Boolean(b.divorced) !== Boolean(a.divorced)) out.push(a.divorced ? "Отмечен развод" : "Развод снят");
  return out;
}

export function describeChange(before: Record<string, unknown> | null, after: Record<string, unknown> | null): { who: string; lines: string[] }[] {
  if (!before || !after) return [];
  const res: { who: string; lines: string[] }[] = [];
  for (const key of Object.keys(before)) {
    const b = before[key] as Person | Family | null;
    const a = after[key] as Person | Family | null;
    if (key.startsWith("p:")) {
      if (!b && a) res.push({ who: nm(a as Person), lines: ["Добавлен(а) в древо"] });
      else if (b && !a) res.push({ who: nm(b as Person), lines: ["Удалён(а) из древа"] });
      else if (b && a) {
        const lines = diffPerson(b as Person, a as Person);
        if (lines.length) res.push({ who: nm(a as Person), lines });
      }
    } else if (b && a) {
      const lines = diffFamily(b as Family, a as Family);
      if (lines.length) res.push({ who: "Семья", lines });
    }
  }
  return res;
}
