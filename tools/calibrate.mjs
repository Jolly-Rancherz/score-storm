// Collects raw single-run feats from the bots so unlock goals can be placed by percentile.
// usage: node tools/calibrate.mjs <skill> <runs> <outfile.json>   (MAXT=seconds cap, default 300)
import { writeFileSync } from 'node:fs';
import { playRun, SKILLS } from './bot.mjs';
const [skill, n, out] = [process.argv[2], +(process.argv[3] ?? 100), process.argv[4] ?? `/tmp/cal/${process.argv[2]}.json`];
const rs = [];
const HUNT = process.env.HUNT ? { perfect: +process.env.HUNT } : {};   // optional: a bot that really goes for PERFECTs
for (let i = 0; i < n; i++) rs.push(playRun({ skill: typeof skill === 'string' && process.env.HUNT ? { ...SKILLS[skill], ...HUNT } : skill, botSeed: i + 1, seed: 5000 + i * 37, maxTime: +(process.env.MAXT ?? 300) }));
writeFileSync(out, JSON.stringify(rs));
