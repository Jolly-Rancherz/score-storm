
## Tuning notes
- Bots in `tools/bot.mjs` (novice → expert) play the pure simulation; `node tools/bot.mjs 100` prints survival stats, `node tools/early.mjs` checks the first 10 s (about 2% or fewer bot deaths there).
- Fall speed is `speedFor(score)` in `js/game.js`; block placement always keeps a reachable gap for the ship (see `freeGap`).
- Real-player tuning still needs a human: adjust `speedFor` and `aimProb` after play-testing.

## Roadmap ideas
Skins, more daily modes, share card, a gentle tutorial-free "ghost" of your best run.
