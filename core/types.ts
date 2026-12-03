/** Shared tree model used by the API and the web app. */

export type Sex = "M" | "F" | "U";

/** A partial date: year is enough, month/day are optional. */
export interface FuzzyDate {
  year?: number;
  month?: number;
  day?: number;
  /** "ABT", "BEF", "AFT", "BET" or none. */
  qualifier?: "about" | "before" | "after" | "between";
  /** Original text from the file, shown when it cannot be parsed. */
  text: string;
}

export interface LifeEvent {
  date?: FuzzyDate;
  place?: string;
}

export interface Person {
  id: string;
  given: string;
  surname: string;
  /** Surname after marriage, shown in brackets. */
  marriedName?: string;
  sex: Sex;
  birth?: LifeEvent;
  death?: LifeEvent;
  /** Storage path of the small version of the person's main photo (shown as the avatar). */
  avatar?: string;
  /** Show this person without death details (date, place, reminders). Set by the admin. */
  hideDeath?: boolean;
  /** True when the person has no death record and is not very old. */
  living: boolean;
  notes: string[];
  /** Family the person was born into. */
  parentFamilyIds: string[];
  /** Families the person is a spouse in. */
  spouseFamilyIds: string[];
}

export interface Family {
  id: string;
  husbandId?: string;
  wifeId?: string;
  childIds: string[];
  marriage?: LifeEvent;
  /** True when the couple divorced: they are shown as "бывшая жена" / "бывший муж". */
  divorced?: boolean;
}

export interface Tree {
  persons: Record<string, Person>;
  families: Record<string, Family>;
  /** Person the app treats as "me" (kinship is computed from here). */
  rootId?: string;
  updatedAt: string;
}

/** What a viewer (not admin) is allowed to see about a living person. */
export interface PublicPerson extends Omit<Person, "notes"> {
  notes: string[];
  /** True when details were hidden for privacy. */
  masked?: boolean;
}
