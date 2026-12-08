# Shellfall

A one-thumb neon arcade game for phones. A glowing ball falls down a shaft between two spiked walls, bouncing from wall to wall on its own. **Tap to hop**: a hop makes it hit the wall higher up, so you choose where it bounces.

## How it plays (0.5)
- One spike ends the run. **Glow bits** (yellow diamonds) wrap a see-through **shell** around the ball, up to 3. A spike cracks the outer shell instead of killing you, followed by a short safety blink. Three PERFECT bounces in a row also grow a shell.
- Each shell makes the ball bigger, so it's easier to hit. Every safe spot always fits a 3-shell ball.
- Points: 1 per wall bounce; CLOSE (+1) and PERFECT (+3) for bouncing right next to a spike; glow bits +2 (+5 when your shells are full), all times the combo multiplier (×1 to ×5). A plain bounce resets the combo.
- **Levels** at 10, 25, 50, 90, 140, 200, then every 60: faster, more and longer spikes, glow bits tucked beside spikes (L2), spiky blocks in the middle (L4), sliding spikes (L5) and narrower safe spots.
- Settings → Controls → Tap action: *Hop* (default) or *Turn around* (a tap flips direction in mid-air, once per wall).

## Collection (0.5)
Shells, maps, trails and sound packs: each has a free starter plus 10 unlockables (2 Common, 2 Uncommon, 2 Rare, 2 Epic, 2 Legendary), all cosmetic. Ten themed sets combine one of each; wearing all four turns on a set bonus. Unlock rules are data in `js/shells.js` (`SOURCES`), so quests and achievements can be added later without touching the UI.

## Tuning
- `node tools/bot.mjs 300` plays the pure simulation with five human-like tap bots (novice → expert) and prints survival, score, level and shell stats. Add `turn` as a third argument for the turn-around control.
- Level numbers live in `js/game.js` (`VX`, `VT`, `GMIN`, `SMIN`, `PSPIKE`, `tierParams`).
- `node tests/unit.mjs` checks rules, storage migration and the bot difficulty targets; `node tests/e2e.mjs` runs the WebKit phone tests; `node tests/previews.mjs` regenerates `previews/`.

## Saved data
Settings, runs, lifetime stats and badges carry over from every earlier version. Because the game changed, the best score, daily best and recent runs start fresh in 0.4; the old best is shown on the Stats screen. 0.5 adds only a `cosmetics` block and keeps the same storage key, so nothing is reset.

## Release
`node tools/build.mjs` stamps the service worker with a content hash, then push to `main` (GitHub Pages).
