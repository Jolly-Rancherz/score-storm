import { playRun } from './bot.mjs';
let shown = 0;
for (let i = 1; i < 60 && shown < 3; i++) {
  const r = playRun({ skill: process.argv[2] ?? 'novice', botSeed: i, seed: 5000 + i * 17, trace: true });
  if (r.time < 10 && r.score<=5) { shown++; console.log('--- run', i, 'score', r.score, 'time', r.time.toFixed(1)); for (const f of r.trace.slice(-30).filter((_, k) => k % 3 === 0)) console.log(JSON.stringify(f)); }
}
