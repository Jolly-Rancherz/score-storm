# Score Storm

Your score attacks you. Each point you earn breaks off the counter as a glossy gem, and the gems fall in a wall with one gap. Slip through, and the closer you skim past a gem, the more it pays.

## How scoring works (0.2)
- **Graze**: when a gem passes within reach of the ship it pays by how tight the pass was: GRAZE 1, CLOSE 3, PERFECT 5 points, each times your multiplier.
- **Multiplier ×1 to ×8**: every graze builds it (a PERFECT builds it twice as fast). A wave you clear without a graze drops it.
- Every cleared wave is worth 1 point on its own, so playing safe still scores, just slowly.
- **Levels**: 20, 50, 100, 200, 350, 500, then every 250 points. Each level shrinks the gap, speeds things up, and adds gems that wobble, split, or arrive in double waves.

## Tuning
- `node tools/bot.mjs 300` plays the pure simulation with five human-like bots (novice → expert) and prints survival and score stats.
- Tier numbers are in `js/game.js` (`LANE`, `ARRIVE`, `EVERY`, special and pair probabilities). The door is always reachable by construction.
- `node tests/unit.mjs` checks rules, storage migration and the bot-measured difficulty targets; `node tests/e2e.mjs` runs the WebKit phone tests; `node tests/previews.mjs` regenerates `previews/`.

## Release
`node tools/build.mjs` stamps the service worker with a content hash, then push to `main` (GitHub Pages).
