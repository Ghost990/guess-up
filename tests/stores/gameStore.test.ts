import { beforeEach, describe, expect, it, vi } from "vitest";
import { getWordPack } from "@/lib/game/wordPacks";
import { useGameStore } from "@/stores/gameStore";

function setup(playerNames = ["Anna", "Béla", "Csilla"], roundsPerPlayer = 2) {
  useGameStore.getState().setupGame({
    playerNames,
    difficulty: "medium",
    roundsPerPlayer,
    roundDuration: 60000,
    language: "en",
  });
}

describe("game store", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useGameStore.setState({
      game: null,
      language: "hu",
      lastResult: null,
      roundHistory: [],
      recentWordKeys: [],
    });
    vi.useRealTimers();
  });

  it("creates a fair localized game and freezes its language", () => {
    setup();
    const state = useGameStore.getState();

    expect(state.game?.settings.totalRounds).toBe(6);
    expect(state.game?.settings.language).toBe("en");
    expect(state.game?.phase).toBe("wordReveal");
    expect(state.game?.currentPlayerIndex).toBe(0);
    expect(getWordPack("en").words).toContainEqual(state.game?.currentWord);

    state.setLanguage("hu");
    expect(useGameStore.getState().language).toBe("en");
  });

  it("randomizes the player order once when the game starts", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    setup(["Anna", "Béla", "Csilla"], 2);

    expect(useGameStore.getState().game?.players.map((player) => player.name))
      .toEqual(["Béla", "Csilla", "Anna"]);
    expect(useGameStore.getState().game?.settings.totalRounds).toBe(6);
  });

  it("rejects invalid and duplicate player lists", () => {
    expect(() => setup(["Anna"])).toThrow();
    expect(() => setup(["Anna", "anna"])).toThrow();
    expect(() => setup(Array.from({ length: 9 }, (_, index) => `${index}`))).toThrow();
  });

  it.each(["lowEnglish", "challenging"] as const)("rejects %s tasks for a non-English game", (difficulty) => {
    expect(() => useGameStore.getState().setupGame({
      playerNames: ["Anna", "Béla"],
      difficulty,
      roundsPerPlayer: 1,
      roundDuration: 60000,
      language: "hu",
    })).toThrow("This difficulty requires the English language.");
  });

  it("starts an English Challenging game from the dedicated task pool", () => {
    useGameStore.getState().setupGame({
      playerNames: ["Anna", "Ben"],
      difficulty: "challenging",
      roundsPerPlayer: 1,
      roundDuration: 60000,
      language: "en",
    });

    expect(useGameStore.getState().game).toMatchObject({
      settings: { language: "en", difficulty: "challenging" },
      currentWord: { difficulty: "challenging" },
    });
  });

  it("freezes the selected pack and validates its difficulty contract", () => {
    expect(() => useGameStore.getState().setupGame({
      playerNames: ["Anna", "Béla"],
      difficulty: "medium",
      roundsPerPlayer: 1,
      roundDuration: 60000,
      language: "hu",
      packId: "challenge-hungarian",
    })).toThrow('does not support difficulty "medium"');

    useGameStore.getState().setupGame({
      playerNames: ["Anna", "Béla"],
      difficulty: "hard",
      roundsPerPlayer: 1,
      roundDuration: 60000,
      language: "hu",
      packId: "challenge-hungarian",
    });
    expect(useGameStore.getState().game?.settings.packId).toBe("challenge-hungarian");
  });

  it("uses an absolute deadline and supports pause/resume", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    setup(["Anna", "Béla"], 1);
    useGameStore.getState().startPlaying();

    const initialDeadline = useGameStore.getState().game?.roundEndsAt;
    expect(initialDeadline).toBe(Date.now() + 60000);

    vi.advanceTimersByTime(12000);
    useGameStore.getState().pauseRound();
    expect(useGameStore.getState().game?.phase).toBe("paused");
    expect(useGameStore.getState().game?.pausedRemainingMs).toBe(48000);

    vi.advanceTimersByTime(5000);
    useGameStore.getState().resumeRound();
    expect(useGameStore.getState().game?.roundEndsAt).toBe(Date.now() + 48000);
  });

  it("validates the guesser and applies the canonical score once", () => {
    setup(["Anna", "Béla"], 1);
    useGameStore.getState().startPlaying();
    const game = useGameStore.getState().game!;
    const presenter = game.players[0];
    const guesser = game.players[1];

    useGameStore.getState().endRound(true, "missing");
    expect(useGameStore.getState().game?.phase).toBe("playing");

    useGameStore.getState().endRound(true, presenter.id);
    expect(useGameStore.getState().game?.phase).toBe("playing");

    useGameStore.getState().endRound(true, guesser.id);
    const result = useGameStore.getState();
    expect(result.game?.phase).toBe("roundEnd");
    expect(result.game?.players.map((player) => player.score)).toEqual([2, 1]);

    result.endRound(true, guesser.id);
    expect(useGameStore.getState().game?.players.map((player) => player.score))
      .toEqual([2, 1]);
  });

  it("advances explicitly and finishes after every player had an equal turn", () => {
    setup(["Anna", "Béla"], 1);
    useGameStore.getState().startPlaying();
    useGameStore.getState().endRound(false);
    expect(useGameStore.getState().game?.phase).toBe("roundEnd");

    useGameStore.getState().startNextRound();
    expect(useGameStore.getState().game).toMatchObject({
      phase: "wordReveal",
      currentRound: 1,
      currentPlayerIndex: 1,
    });

    useGameStore.getState().startPlaying();
    useGameStore.getState().endRound(false);
    expect(useGameStore.getState().game?.phase).toBe("gameOver");
    expect(useGameStore.getState().game?.currentRound).toBe(1);
  });

  it("records versioned correct, passed, and timed-out recap events", () => {
    setup(["Anna", "Béla"], 2);
    useGameStore.getState().startPlaying();
    const firstGame = useGameStore.getState().game!;
    useGameStore.getState().endRound(true, firstGame.players[1].id);
    useGameStore.getState().startNextRound();
    useGameStore.getState().startPlaying();
    useGameStore.getState().endRound(false, undefined, "passed");
    useGameStore.getState().startNextRound();
    useGameStore.getState().startPlaying();
    useGameStore.getState().endRound(false, undefined, "timedOut");

    expect(useGameStore.getState().roundHistory.map((event) => event.outcome)).toEqual([
      "correct",
      "passed",
      "timedOut",
    ]);
    expect(useGameStore.getState().roundHistory.every((event) => event.schemaVersion === 1))
      .toBe(true);
  });

  it.each([
    { packId: "classic-hungarian", language: "hu", difficulty: "hard", categories: ["draw"], games: 3 },
    { packId: "movies-hungarian", language: "hu", difficulty: "easy", categories: ["draw"], games: 1 },
    { packId: "series-hungarian", language: "hu", difficulty: "medium", categories: ["draw"], games: 1 },
    { packId: "gaming-english", language: "en", difficulty: "medium", categories: ["signal"], games: 1 },
    { packId: "classic-english", language: "en", difficulty: "lowEnglish", categories: ["draw"], games: 3 },
  ] as const)(
    "never repeats a word across $games full-length $packId $difficulty game(s)",
    ({ packId, language, difficulty, categories, games }) => {
      const played: string[] = [];
      for (let index = 0; index < games; index += 1) {
        useGameStore.getState().setupGame({
          playerNames: Array.from({ length: 8 }, (_, player) => `Player ${player}`),
          difficulty,
          roundsPerPlayer: 4,
          roundDuration: 60000,
          language,
          packId,
          categories: [...categories],
        });
        while (useGameStore.getState().game?.phase !== "gameOver") {
          played.push(useGameStore.getState().game!.currentWord.text.toLowerCase());
          useGameStore.getState().startPlaying();
          useGameStore.getState().endRound(false);
          useGameStore.getState().startNextRound();
        }
        useGameStore.getState().resetGame();
      }

      expect(played).toHaveLength(32 * games);
      expect(new Set(played).size).toBe(played.length);
    },
  );

  it("loads saves without a word history and keeps persisting new words", async () => {
    localStorage.setItem("guessup-game-state", JSON.stringify({
      state: { game: null, language: "hu", lastResult: null, roundHistory: [] },
      version: 3,
    }));
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().recentWordKeys).toEqual([]);

    setup(["Anna", "Béla"], 1);
    const saved = JSON.parse(localStorage.getItem("guessup-game-state")!);
    expect(saved.state.recentWordKeys).toHaveLength(1);
  });

  it("resets the game while keeping the selected language", () => {
    setup(["Anna", "Béla"], 1);
    useGameStore.getState().resetGame();

    expect(useGameStore.getState()).toMatchObject({
      game: null,
      lastResult: null,
      roundHistory: [],
      language: "en",
    });
  });
});
