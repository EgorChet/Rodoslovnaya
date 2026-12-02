// Fictional demo family. Nothing here is real.
import { parseGedcom } from "../../../core/gedcom.js";
import type { Tree } from "../../../core/types.js";

const DEMO_GEDCOM = `0 HEAD
1 CHAR UTF-8
1 SOUR DEMO
0 @I1@ INDI
1 NAME Алексей /Иванов/
2 GIVN Алексей
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE 12 MAR 1982
2 PLAC Москва
1 FAMC @F2@
1 FAMS @F1@
0 @I2@ INDI
1 NAME Дмитрий /Иванов/
2 GIVN Дмитрий
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE ABT 1955
2 PLAC Тула
1 FAMC @F3@
1 FAMS @F2@
0 @I3@ INDI
1 NAME Елена /Иванова/
2 GIVN Елена
2 SURN Иванова
2 _MARNM Смирнова
1 SEX F
1 BIRT
2 DATE 1957
2 PLAC Москва
1 FAMC @F5@
1 FAMS @F2@
0 @I4@ INDI
1 NAME Мария /Иванова/
2 GIVN Мария
2 SURN Иванова
2 _MARNM Петрова
1 SEX F
1 BIRT
2 DATE 3 JUN 1985
2 PLAC Москва
1 FAMS @F1@
0 @I5@ INDI
1 NAME Софья /Иванова/
2 GIVN Софья
2 SURN Иванова
1 SEX F
1 BIRT
2 DATE 8 AUG 2012
2 PLAC Москва
1 FAMC @F1@
0 @I6@ INDI
1 NAME Никита /Иванов/
2 GIVN Никита
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE 21 NOV 2015
2 PLAC Москва
1 FAMC @F1@
0 @I7@ INDI
1 NAME Пётр /Иванов/
2 GIVN Пётр
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE 1 FEB 1928
2 PLAC Тула
1 DEAT
2 DATE 14 NOV 1999
2 PLAC Тула
1 FAMC @F4@
1 FAMS @F3@
1 NOTE Работал инженером на оружейном заводе в Туле.
2 CONT Выдуманный человек для демонстрации.
0 @I8@ INDI
1 NAME Анна /Иванова/
2 GIVN Анна
2 SURN Иванова
2 _MARNM Сидорова
1 SEX F
1 BIRT
2 DATE 1931
2 PLAC Калуга
1 DEAT
2 DATE 2 MAY 2008
2 PLAC Тула
1 FAMS @F3@
0 @I9@ INDI
1 NAME Фёдор /Иванов/
2 GIVN Фёдор
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE ABT 1899
2 PLAC Калуга
1 DEAT
2 DATE 1961
2 PLAC Тула
1 FAMS @F4@
0 @I10@ INDI
1 NAME Прасковья /Иванова/
2 GIVN Прасковья
2 SURN Иванова
2 _MARNM Кузнецова
1 SEX F
1 BIRT
2 DATE ABT 1903
2 PLAC Калуга
1 DEAT
2 DATE 1975
2 PLAC Тула
1 FAMS @F4@
0 @I11@ INDI
1 NAME Василий /Иванов/
2 GIVN Василий
2 SURN Иванов
1 SEX M
1 BIRT
2 DATE 1 JAN 1931
2 PLAC Тула
1 FAMC @F3@
0 @I12@ INDI
1 NAME Иван /Смирнов/
2 GIVN Иван
2 SURN Смирнов
1 SEX M
1 BIRT
2 DATE 1929
2 PLAC Вильнюс
1 DEAT
2 DATE 1991
2 PLAC Москва
1 FAMC @F6@
1 FAMS @F5@
0 @I13@ INDI
1 NAME Лидия /Смирнова/
2 GIVN Лидия
2 SURN Смирнова
2 _MARNM Гольдберг
1 SEX F
1 BIRT
2 DATE 1933
2 PLAC Витебск
1 DEAT
2 DATE 2010
2 PLAC Москва
1 FAMS @F5@
0 @I14@ INDI
1 NAME Давид /Смирнов/
2 GIVN Давид
2 SURN Смирнов
1 SEX M
1 BIRT
2 DATE ABT 1900
2 PLAC Вильнюс
1 DEAT
2 DATE 1941
2 PLAC Вильнюс
1 FAMS @F6@
0 @I15@ INDI
1 NAME Рахиль /Смирнова/
2 GIVN Рахиль
2 SURN Смирнова
2 _MARNM Каплан
1 SEX F
1 BIRT
2 DATE ABT 1905
2 PLAC Каунас
1 DEAT
2 DATE 1941
2 PLAC Вильнюс
1 FAMS @F6@
0 @I16@ INDI
1 NAME Ольга /Смирнова/
2 GIVN Ольга
2 SURN Смирнова
1 SEX F
1 BIRT
2 DATE 1960
2 PLAC Москва
1 FAMC @F5@
0 @I17@ INDI
1 NAME Сергей /Петров/
2 GIVN Сергей
2 SURN Петров
1 SEX M
1 BIRT
2 DATE 1983
2 PLAC Санкт-Петербург
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I4@
1 CHIL @I5@
1 CHIL @I6@
1 MARR
2 DATE 2010
2 PLAC Москва
0 @F2@ FAM
1 HUSB @I2@
1 WIFE @I3@
1 CHIL @I1@
1 MARR
2 DATE 1980
2 PLAC Москва
0 @F3@ FAM
1 HUSB @I7@
1 WIFE @I8@
1 CHIL @I2@
1 CHIL @I11@
0 @F4@ FAM
1 HUSB @I9@
1 WIFE @I10@
1 CHIL @I7@
0 @F5@ FAM
1 HUSB @I12@
1 WIFE @I13@
1 CHIL @I3@
1 CHIL @I16@
0 @F6@ FAM
1 HUSB @I14@
1 WIFE @I15@
1 CHIL @I12@
0 TRLR`;

export function demoTree(): Tree {
  const t = parseGedcom(DEMO_GEDCOM, new Date("2026-12-02"));
  t.rootId = "@I1@";
  return t;
}
