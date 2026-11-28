const germanCollator = new Intl.Collator("de-CH", { sensitivity: "base", numeric: true });

export function compareAlphabetically(a: string, b: string) {
  return germanCollator.compare(a.trim(), b.trim());
}
