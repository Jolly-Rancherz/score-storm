# Shellfall

A one-thumb neon arcade game for phones. A glowing ball falls down a shaft between two spiked walls, bouncing from wall to wall on its own. **Tap to hop**: a hop makes it hit the wall higher up, so you choose where it bounces.

## How it plays (0.6)
- One spike ends the run. **Glow bits** (yellow diamonds) wrap a see-through **shell** around the ball, up to 3. A spike cracks the outer shell instead of killing you, followed by a short safety blink. Three PERFECT bounces in a row also grow a shell.
- Each shell makes the ball bigger, so it's easier to hit. Every safe spot always fits a 3-shell ball.
- Points only come from real progress: +1 for each spike strip or block you get past (each counts once, ever, and is paid as the next wall bounce completes); CLOSE (+1) and PERFECT (+3) for bouncing right next to a spike (a strip can be graded once); glow bits +2 (+5 when your shells are full), all times the combo multiplier (×1 to ×5). A plain bounce resets the combo. Hopping in place or climbing back up the shaft scores nothing, and taps closer than 0.2 s apart give a weaker hop, so mashing never helps.
- **Always possible:** difficulty rises forever but is capped (speed, gap and density limits), a spike-free pocket always surrounds each block, and no stretch ever has both walls spiked for more than 160 units, so a 3-shell ball can always get through. `node tests/solvable.mjs` proves it with a perfect-play bot (a beam search over the ball's physics) that must reach score 1000 and survive levels 20, 40 and 100 without a single unavoidable hit.
- Only one way to play: tap to **hop**. The old alternative control (a tap flipping the ball's side) is gone; saves that had it selected simply use Hop.
- **Levels** at 10, 25, 50, 90, 140, 200, then every 60: faster, more and longer spikes, glow bits tucked beside spikes (L2), spiky blocks in the middle (L4), sliding spikes (L5) and narrower safe spots.

## Collection (0.6)
Shells, maps, trails and sound packs: each has a free starter plus 10 unlockables (2 Common, 2 Uncommon, 2 Rare, 2 Epic, 2 Legendary), all cosmetic. Ten themed sets combine one of each; wearing all four turns on a set bonus. Since 0.6 every unlock is a **single-run skill feat** (a score, a level, PERFECTs in a run or in a row, a combo, levels cleared without losing a shell, levels carrying 2 or 3 shells), placed with the bots: Common ≈ the Average bot's good runs, Uncommon ≈ Skilled median, Rare ≈ Skilled's best, Epic ≈ Expert median, Legendary ≈ Expert's top 5–10%. Anything a save had earned under the 0.5 rules stays unlocked (`cosmetics.owned`, see `js/legacy.js`). Unlock rules are data (`source` on each item, evaluated by `SOURCES` in `js/shells.js`), so quests and achievements can be added later without touching the UI.

## Tuning
- `node tools/spam.mjs` plays five exploit bots (mash, fast, climb, hover, sink) with an unkillable ball: none can farm score or a feat. `node tools/calibrate.mjs <skill> <runs>` dumps single-run feats per bot for placing unlock goals.
- `node tools/bot.mjs 300` plays the pure simulation with five human-like tap bots (novice → expert) and prints survival, score, level and shell stats.
- Level numbers live in `js/game.js` (`VX`, `VT`, `GMIN`, `SMIN`, `PSPIKE`, `tierParams`).
- `node tests/unit.mjs` checks rules, storage migration and the bot difficulty targets; `node tests/e2e.mjs` runs the WebKit phone tests; `node tests/previews.mjs` regenerates `previews/`.

## Saved data
Settings, runs, lifetime stats and badges carry over from every earlier version. Because the game changed, the best score, daily best and recent runs start fresh in 0.4; the old best is shown on the Stats screen. 0.5 adds only a `cosmetics` block and keeps the same storage key, so nothing is reset. 0.6 adds `cosmetics.owned` and `cosmetics.rules`: on first load, every item the save had earned under the 0.5 rules is written to `owned` (never taken away), the new single-run feat stats start at zero (the old lifetime numbers came from farmable scoring), and a saved setting for the removed alternative control is dropped. Best score, runs, stats, badges and settings are untouched.

## Release
`node tools/build.mjs` stamps the service worker with a content hash, then push to `main` (GitHub Pages).
