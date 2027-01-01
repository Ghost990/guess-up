import type { Language } from "@/types";

/** Large enough to remember every shipped task; keeps localStorage usage bounded. */
export const MAX_RECENT_WORDS = 4000;

/**
 * Identifies a word by its visible text, so the same word is recognized even when
 * it appears under different IDs, difficulties, or packs.
 */
export function getWordKey(language: Language, text: string): string {
  return `${language}:${text.normalize("NFC").trim().toLocaleLowerCase(language)}`;
}

/** Appends a word as the most recent one; the history stays unique and oldest-first. */
export function rememberWord(
  recentWordKeys: readonly string[],
  language: Language,
  text: string,
): string[] {
  const key = getWordKey(language, text);
  return [...recentWordKeys.filter((entry) => entry !== key), key].slice(-MAX_RECENT_WORDS);
}
