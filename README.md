# Word game

A referee's phone app for a spoken word game between two teams of two. The referee types the words; the app runs the clock, score, steals, fouls and tie-breaks. Teams can be named, and it says when the next word could win or lose the match.

This is phase 1 of the specification: custom words only, entirely in the browser. There is no backend, account or stored history. The game lives in the current tab's session storage.

## Run it

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev -- --host` | Also serves the app to phones on the same Wi-Fi |
| `npm test` | Runs every test |
| `npm run build` | Type checks, then builds a static site into `dist` |

Keeping the screen awake needs HTTPS, so it won't work on a phone over plain Wi-Fi. The app shows a warning and plays on.

## Publish it

Every push to `main` is tested, built and published to https://yeff-fdn.github.io/Word-Game/ by `.github/workflows/pages.yml`. In the repository's **Settings > Pages**, **Source** must be **GitHub Actions**. The "Deploy from a branch" option publishes the unbuilt source, which browsers can't run.

## Where things are

| Path | Contents |
|---|---|
| `src/game/match.ts` | Every match rule, in one pure reducer |
| `src/game/stakes.ts` | Works out when a word decides the match, by playing it out through the real rules |
| `src/game/words.ts` | List checks. A word's "family" is just its spelling for now |
| `src/game/deal.ts` | Shuffling and dealing |
| `src/game/app.ts` | Setup, and moving between setup and a match |
| `src/device/` | Sound, screen wake lock and session storage |
| `src/screens/` | One component per screen |
| `tests/` | Named after the spec's acceptance checks, such as G03 and U02 |

## Phase 2

Automatic words, difficulty and real family checks (Defying and Defiant) need the word catalogue. `checkWords` and `dealWords` are the two functions an API would replace. The match reducer only sees dealt cards, so it shouldn't need to change.
