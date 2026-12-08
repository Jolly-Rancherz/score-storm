// The unlock rules of Shellfall 0.5. Saves made before 0.6 keep every cosmetic they had already earned under these rules,
// even though 0.6 asks for harder single-run feats (see Store.grantEarned). [type, key, goal] per kind:id.
export const LEGACY_RULES = {
 "shell": {
  "bubble": ["stat", "bits", 12],
  "honeycomb": ["stat", "best", 40],
  "ice": ["stat", "runs", 15],
  "crystal": ["stat", "perfects", 30],
  "neon": ["stat", "best", 100],
  "lava": ["stat", "cracks", 25],
  "galaxy": ["stat", "best", 200],
  "gold": ["stat", "shells", 150],
  "prism": ["stat", "best", 450],
  "aurora": ["run", "bestFullLevel", 4]
 },
 "map": {
  "sea": ["stat", "runs", 10],
  "desert": ["stat", "bestTier", 3],
  "frost": ["stat", "bits", 40],
  "jungle": ["stat", "best", 60],
  "candy": ["stat", "runs", 60],
  "lava": ["stat", "perfects", 80],
  "synth": ["stat", "best", 220],
  "space": ["stat", "time", 5400],
  "vault": ["stat", "best", 450],
  "abyss": ["stat", "perfects", 750]
 },
 "trail": {
  "bubbles": ["stat", "bits", 18],
  "sparks": ["stat", "bestTier", 4],
  "frost": ["stat", "runs", 25],
  "leaves": ["stat", "shells", 30],
  "candy": ["stat", "perfects", 60],
  "magma": ["stat", "cracks", 40],
  "synth": ["stat", "best", 250],
  "stardust": ["stat", "time", 7200],
  "royal": ["stat", "runs", 250],
  "aurora": ["run", "bestFullLevel", 5]
 },
 "sound": {
  "sea": ["stat", "runs", 12],
  "desert": ["stat", "bits", 25],
  "frost": ["stat", "perfects", 40],
  "jungle": ["stat", "shells", 45],
  "candy": ["stat", "best", 130],
  "lava": ["stat", "cracks", 55],
  "synth": ["stat", "runs", 120],
  "space": ["stat", "perfects", 200],
  "vault": ["stat", "best", 500],
  "abyss": ["run", "bestPerfectRun", 40]
 }
};
