import { playRun } from './bot.mjs';
for (const skill of ['novice','casual','average']) {
  let e10=0,e20=0,n=300; const sc=[];
  for (let i=1;i<=n;i++){ const r=playRun({skill,botSeed:i,seed:5000+i*17,maxTime:400}); if(r.time<10){e10++;sc.push(r.score);} if(r.time<20)e20++; }
  console.log(skill,'die<10s',(e10/n*100).toFixed(1)+'%','die<20s',(e20/n*100).toFixed(1)+'%','scores of early',sc.slice(0,15).join(','));
}
