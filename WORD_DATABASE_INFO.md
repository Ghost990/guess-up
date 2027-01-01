# Hoppra! task-pack reference

The current game ships two large localized base libraries and six isolated theme sources.

Base libraries:

- `src/data/words-hu.json` — Hungarian, version 2.1.0
- `src/data/words-en.json` — English, version 2.4.0

Dedicated theme sources:

- `src/data/movies-hu.json`, `src/data/movies-en.json`
- `src/data/series-hu.json`, `src/data/series-en.json`
- `src/data/gaming-hu.json`, `src/data/gaming-en.json`

Each dedicated source is version 1.1.0 and contains 97–99 tasks, with at least 40 per difficulty and category.

## Verified counts

### Hungarian

- Total: **976**
- `easy`: 341
- `medium`: 347
- `hard`: 288
- Unique IDs: 976

### English

- Total: **1,500**
- `lowEnglish`: 300
- `easy`: 300
- `medium`: 300
- `challenging`: 300
- `hard`: 300
- Unique IDs: 1,500

### Dedicated themes

- Movies: 98 Hungarian + 98 English
- Series: 97 Hungarian + 97 English
- Gaming: 99 Hungarian + 99 English
- Additional isolated tasks: **588**
- Repository total: **3,064 records across eight JSON sources**

Supported category identifiers are `draw`, `explain`, and `signal`. A task can be compatible with one or more categories.

## JSON structure

```json
{
  "metadata": {
    "version": "2.4.0",
    "language": "en",
    "totalWords": 1500,
    "categories": ["draw", "explain", "signal"],
    "difficulties": ["lowEnglish", "easy", "medium", "challenging", "hard"],
    "lastUpdated": "2027-01-01"
  },
  "words": [
    {
      "id": "low-draw-001",
      "text": "apple",
      "categories": ["draw"],
      "difficulty": "lowEnglish",
      "length": 5,
      "tags": ["low-english", "draw"]
    }
  ]
}
```

## Runtime selection

`src/lib/game/wordPacks.ts`:

- resolves the selected immutable `packId` through the manifest registry;
- loads that manifest's registered base or isolated content source;
- verifies the source locale matches the frozen game language;
- filters by exact difficulty;
- filters by category compatibility;
- excludes task IDs already used in the current game;
- skips words played in earlier games on the device, matched by visible text (`src/lib/game/wordHistory.ts`);
- falls back to the least recently played quarter once every matching word has been played;
- throws when no matching task exists.

Selection uses the shared randomization helper rather than `Array.sort(() => Math.random() - 0.5)`.

## Adding tasks

A new task must:

- have an ID unique within its JSON content source;
- not repeat the visible text of another task of the same difficulty in that source;
- come with a Hungarian gloss in `src/content/hints/lowEnglishHuGlosses.ts` if it is `lowEnglish`;
- use a difficulty declared in that pack's metadata;
- include at least one supported category;
- have localized, family-appropriate text;
- keep `length` consistent with the visible task text;
- update `metadata.totalWords` and `metadata.lastUpdated`;
- pass the word-pack and full project checks.

Run:

```bash
pnpm test -- tests/lib/wordPacks.test.ts
pnpm check
pnpm test:e2e
```

When adding a new content source, register it in `src/content/packs/contentSources.ts` and add a compatible versioned manifest under `src/content/packs/manifests`.

Do not maintain hand-written distribution numbers in multiple documents. This file and each JSON source's metadata are the human-readable references; the JSON arrays, registry, and tests are the final executable source of truth.
