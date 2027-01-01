import { describe, expect, it, vi } from "vitest";
import {
  getWordPack,
  getWordPackForContentSource,
  pickWord,
} from "@/lib/game/wordPacks";
import { taskContentSources, taskPackRegistry } from "@/content/packs";
import { getWordKey } from "@/lib/game/wordHistory";
import type { Category, Difficulty, Language } from "@/types";

const languages: Language[] = ["hu", "en"];
const standardDifficulties: Difficulty[] = ["easy", "medium", "hard"];
const categories: Category[] = ["draw", "explain", "signal"];
/** 8 players x 4 rounds, all in a single category. */
const LONGEST_GAME_ROUNDS = 32;

describe("localized word packs", () => {
  it.each(languages)("%s contains a healthy, valid task pool", (language) => {
    const pack = getWordPack(language);
    const ids = new Set(pack.words.map((word) => word.id));

    expect(pack.metadata.language).toBe(language);
    expect(pack.words).toHaveLength(pack.metadata.totalWords);
    expect(ids.size).toBe(pack.words.length);

    for (const difficulty of standardDifficulties) {
      for (const category of categories) {
        const matching = pack.words.filter(
          (word) =>
            word.difficulty === difficulty && word.categories.includes(category),
        );
        expect(matching.length).toBeGreaterThanOrEqual(100);
      }
    }
  });

  it("ships a large Low English pool for every category", () => {
    const pack = getWordPack("en");

    for (const category of categories) {
      const matching = pack.words.filter(
        (word) =>
          word.difficulty === "lowEnglish" && word.categories.includes(category),
      );
      expect(matching.length).toBeGreaterThanOrEqual(40);
    }
  });

  it("ships balanced English Challenging and Hard pools", () => {
    const pack = getWordPack("en");

    for (const difficulty of ["challenging", "hard"] as const) {
      for (const category of categories) {
        const matching = pack.words.filter(
          (word) => word.difficulty === difficulty && word.categories.includes(category),
        );
        expect(matching).toHaveLength(100);
      }
    }
  });

  it("validates the researched upper-tier expansion contract", () => {
    const words = getWordPack("en").words;
    const additions = words.filter((word) =>
      word.id.startsWith("upper-en-"),
    );
    const normalizedTexts = additions.map((word) => word.text.trim().toLocaleLowerCase("en"));
    const existingTexts = new Set(
      words
        .filter((word) => !word.id.startsWith("upper-en-"))
        .map((word) => word.text.trim().toLocaleLowerCase("en")),
    );

    expect(additions).toHaveLength(180);
    expect(new Set(normalizedTexts).size).toBe(additions.length);
    for (const word of additions) {
      expect(word.text).toBe(word.text.trim());
      expect(word.text.length).toBeGreaterThan(0);
      expect(word.text.length).toBeLessThanOrEqual(60);
      expect(existingTexts.has(word.text.toLocaleLowerCase("en"))).toBe(false);
      expect(word.length).toBe(word.text.length);
      expect(word.categories).toHaveLength(1);
      expect(word.tags).toContain(word.difficulty);
      expect(word.tags).toContain(word.categories[0]);
      expect(word.tags).toContain("original-expansion");
    }
  });

  it("selects from the requested language, difficulty, and category", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const word = pickWord({
      language: "en",
      difficulty: "hard",
      category: "signal",
    });
    const englishPack = getWordPack("en");

    expect(englishPack.words).toContainEqual(word);
    expect(word.difficulty).toBe("hard");
    expect(word.categories).toContain("signal");
    vi.restoreAllMocks();
  });

  it("enforces the selected experience pack compatibility", () => {
    const challengeWord = pickWord({
      language: "hu",
      difficulty: "hard",
      category: "draw",
      packId: "challenge-hungarian",
    });
    expect(challengeWord.difficulty).toBe("hard");

    expect(() => pickWord({
      language: "hu",
      difficulty: "medium",
      category: "draw",
      packId: "challenge-hungarian",
    })).toThrow('does not support difficulty "medium"');
  });

  it("reuses the matching pool only after all matching tasks were used", () => {
    const pack = getWordPack("hu");
    const matchingIds = pack.words
      .filter((word) => word.difficulty === "easy" && word.categories.includes("draw"))
      .map((word) => word.id);
    const word = pickWord({
      language: "hu",
      difficulty: "easy",
      category: "draw",
      excludeIds: matchingIds,
    });

    expect(matchingIds).toContain(word.id);
  });

  it("never repeats a visible word within one difficulty of a content source", () => {
    for (const source of taskContentSources) {
      for (const difficulty of source.difficulties) {
        const keys = getWordPackForContentSource(source.id).words
          .filter((word) => word.difficulty === difficulty)
          .map((word) => getWordKey(source.locale, word.text));
        expect(new Set(keys).size, `${source.id} ${difficulty}`).toBe(keys.length);
      }
    }
  });

  it("skips words played earlier, even when they come from another difficulty", () => {
    const easyDraw = getWordPack("en").words.filter(
      (word) => word.difficulty === "easy" && word.categories.includes("draw"),
    );
    const [fresh, ...played] = easyDraw;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const word = pickWord({
        language: "en",
        difficulty: "easy",
        category: "draw",
        recentWordKeys: played.map((entry) => getWordKey("en", entry.text.toUpperCase())),
      });
      expect(word.id).toBe(fresh.id);
    }
  });

  it("recycles the least recently played words once everything was played", () => {
    const easyDraw = getWordPack("en").words.filter(
      (word) => word.difficulty === "easy" && word.categories.includes("draw"),
    );
    const oldest = new Set(easyDraw.slice(0, easyDraw.length / 4).map((word) => word.id));

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const word = pickWord({
        language: "en",
        difficulty: "easy",
        category: "draw",
        recentWordKeys: easyDraw.map((entry) => getWordKey("en", entry.text)),
      });
      expect(oldest.has(word.id)).toBe(true);
    }
  });

  it.each([
    { packId: "movies-hungarian", language: "hu", idPrefix: "movies-hu-" },
    { packId: "movies-english", language: "en", idPrefix: "movies-en-" },
    { packId: "series-hungarian", language: "hu", idPrefix: "series-hu-" },
    { packId: "series-english", language: "en", idPrefix: "series-en-" },
    { packId: "gaming-hungarian", language: "hu", idPrefix: "gaming-hu-" },
    { packId: "gaming-english", language: "en", idPrefix: "gaming-en-" },
  ] as const)("keeps $packId isolated to its themed runtime source", ({ packId, language, idPrefix }) => {
    const manifest = taskPackRegistry.getById(packId);
    expect(manifest).toBeDefined();

    const sourcePack = getWordPackForContentSource(manifest!.contentSource.id);
    expect(sourcePack.words).toHaveLength(sourcePack.metadata.totalWords);
    expect(getWordPack(language).words.some((word) => word.id.startsWith(idPrefix))).toBe(false);

    for (const difficulty of manifest!.compatibility.difficulties) {
      for (const category of manifest!.compatibility.categories) {
        const candidates = sourcePack.words.filter(
          (word) => word.difficulty === difficulty && word.categories.includes(category),
        );
        expect(candidates.length).toBeGreaterThanOrEqual(LONGEST_GAME_ROUNDS);

        const word = pickWord({ language, difficulty, category, packId });
        expect(word.id.startsWith(idPrefix)).toBe(true);
        expect(candidates).toContainEqual(word);
      }
    }
  });
});
