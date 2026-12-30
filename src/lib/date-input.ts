import { format, isValid } from "date-fns";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A two-digit year: up to 20 years ahead is this century, older ones the last (dates of birth). */
function fullYear(year: number) {
  if (year >= 100) return year;
  const now = new Date().getFullYear() % 100;
  return year <= now + 20 ? 2000 + year : 1900 + year;
}

function iso(year: number, month: number, day: number) {
  const date = new Date(fullYear(year), month - 1, day);
  // 31/02 and 13/13 are refused, not rolled over into the next month.
  if (!isValid(date) || date.getMonth() !== month - 1 || date.getDate() !== day || date.getFullYear() < 1900 || date.getFullYear() > 2100) return null;
  return format(date, "yyyy-MM-dd");
}

/**
 * A typed date as yyyy-MM-dd, or null when it can't be read. Day first, as written in India:
 * 30/12/2026, 30-12-26, 30.12.2026, 30122026, 30 Dec 2026, 30-dec-26; and 2026-12-30.
 */
export function parseTypedDate(text: string): string | null {
  const value = text.trim().toLowerCase();
  if (!value) return null;
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value);
  if (match) return iso(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[-/. ]+(\d{1,2})[-/. ]+(\d{2}|\d{4})$/.exec(value);
  if (match) return iso(Number(match[3]), Number(match[2]), Number(match[1]));
  match = /^(\d{2})(\d{2})(\d{2}|\d{4})$/.exec(value);
  if (match) return iso(Number(match[3]), Number(match[2]), Number(match[1]));
  match = /^(\d{1,2})[-/. ]*([a-z]{3,9})[-/., ]*(\d{2}|\d{4})$/.exec(value);
  if (match) {
    const month = MONTHS.indexOf(match[2].slice(0, 3)) + 1;
    return month ? iso(Number(match[3]), month, Number(match[1])) : null;
  }
  return null;
}

/** yyyy-MM-dd as the box shows and is typed: dd/MM/yyyy. */
export function typedDateText(value: string | undefined | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}
