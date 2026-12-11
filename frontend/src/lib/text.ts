/**
 * A label as it reads mid-sentence: the first letter lower-cased, unless the
 * first word is the pronoun "I" or an acronym ("IT team only").
 */
export function midSentence(label: string): string {
  const firstWord = label.split(/[\s’',]/)[0] ?? "";
  if (firstWord === "I" || /^[A-Z]{2}/.test(firstWord)) return label;
  return label.charAt(0).toLowerCase() + label.slice(1);
}
