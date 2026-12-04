/**
 * Text choices for a SearchableSelect. A saved value that is no longer offered
 * (made inactive or renamed in Masters) is kept, so the record doesn't look empty.
 */
export function textOptions(values: readonly string[], current?: string | null) {
  const all = current && !values.includes(current) ? [...values, current] : values;
  return all.map((value) => ({ value, label: value }));
}
