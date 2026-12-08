# Score Storm

You are a glowing orb in free fall. Walls slide in from the left and the right with a gap between them; steer with one thumb and fall through.

## How scoring works (0.3)
- Every gap you pass is 1 point.
- **Skim**: pass close to a wall edge for a bonus: GRAZE 1, CLOSE 3, PERFECT 5 points, each times your multiplier.
- **Multiplier ×1 to ×8**: each skim builds it (PERFECT builds it twice as fast). A gap passed without a skim drops it.
- **Levels** at 10, 25, 50, 90, 140, 200, 280, then every 100. Each level shrinks the gap and speeds the fall; level 2 adds swaying gaps, level 3 closing walls, level 4 double gates.

## Tuning
- `node tools/bot.mjs 300` plays the pure simulation with five human-like bots (novice → expert) and prints survival and score stats.
- Level numbers are in `js/game.js` (`LANE`, `SPEED`, `EVERY`, sway, pinch and pair probabilities). Swaying and closing walls freeze before they reach the orb, and the next gap is always reachable by construction.
- `node tests/unit.mjs` checks rules, storage migration and the bot-measured difficulty targets; `node tests/e2e.mjs` runs the WebKit phone tests; `node tests/previews.mjs` regenerates `previews/`.

## Release
`node tools/build.mjs` stamps the service worker with a content hash, then push to `main` (GitHub Pages).
