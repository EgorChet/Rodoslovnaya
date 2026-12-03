import type { FuzzyDate, LifeEvent, Person } from "@core/types";

export const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** "12 февраля 1889", "около 1869", "до 14 января 1980". */
export function dateRu(d?: FuzzyDate): string {
  if (!d) return "";
  if (d.year === undefined) return d.text;
  const parts: string[] = [];
  if (d.day && d.month) parts.push(String(d.day));
  if (d.month) parts.push(MONTHS_GEN[d.month - 1]);
  parts.push(String(d.year));
  const body = parts.join(" ");
  if (d.qualifier === "about") return `около ${body}`;
  if (d.qualifier === "before") return `до ${body}`;
  if (d.qualifier === "after") return `после ${body}`;
  if (d.qualifier === "between") return d.text.replace(/BET\s+/i, "между ").replace(/\s+AND\s+/i, " и ");
  return body;
}

export function eventRu(e?: LifeEvent): string {
  if (!e) return "";
  return [dateRu(e.date), e.place].filter(Boolean).join(", ");
}

export function initials(p: Person): string {
  const a = p.given.trim()[0] ?? "";
  const b = p.surname.trim()[0] ?? "";
  return (a + b).toUpperCase() || "?";
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m100 >= 11 && m100 <= 14) return many;
  if (m10 === 1) return one;
  if (m10 >= 2 && m10 <= 4) return few;
  return many;
}

export function daysText(n: number): string {
  if (n === 0) return "сегодня";
  if (n === 1) return "завтра";
  return `через ${n} ${plural(n, "день", "дня", "дней")}`;
}

export const MONTH_NAMES = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

/** "Родился" / "Родилась" / "Родился(лась)" depending on what is known about the person. */
export const gw = (sex: string | undefined, m: string, f: string, u: string) => (sex === "M" ? m : sex === "F" ? f : u);
export const bornWord = (sex?: string) => gw(sex, "Родился", "Родилась", "Родился(лась)");
export const diedWord = (sex?: string) => gw(sex, "Умер", "Умерла", "Умер(ла)");
