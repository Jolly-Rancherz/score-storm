// Themed sets (0.5): one map + one shell + one trail of the same rarity tier. Pieces share a theme but use different
// colours, so the ball, its shells and its trail always stand out from the map. Equipping all three pieces of a set
// turns on a cosmetic SET BONUS (a signature effect on bounces, perfects or cracks). Cosmetic only.
export const SETS = [
  { id: 'sea', name: 'Deep Sea', rarity: 'common', map: 'sea', shell: 'bubble', trail: 'bubbles', sound: 'sea', bonus: 'Bubbles pop out on every bounce' },
  { id: 'desert', name: 'Desert Dusk', rarity: 'common', map: 'desert', shell: 'honeycomb', trail: 'sparks', sound: 'desert', bonus: 'Sunset sparks burst on every bounce' },
  { id: 'frost', name: 'Frostbite', rarity: 'uncommon', map: 'frost', shell: 'crystal', trail: 'frost', sound: 'frost', bonus: 'Frost spreads from the wall on each bounce' },
  { id: 'jungle', name: 'Jungle Glow', rarity: 'uncommon', map: 'jungle', shell: 'ice', trail: 'leaves', sound: 'jungle', bonus: 'Fireflies scatter on PERFECT bounces' },
  { id: 'candy', name: 'Candy Land', rarity: 'rare', map: 'candy', shell: 'lava', trail: 'candy', sound: 'candy', bonus: 'Candy beads pop on PERFECT bounces' },
  { id: 'lava', name: 'Lava Core', rarity: 'rare', map: 'lava', shell: 'neon', trail: 'magma', sound: 'lava', bonus: 'A molten ring flares on cracks' },
  { id: 'synth', name: 'Synthwave', rarity: 'epic', map: 'synth', shell: 'galaxy', trail: 'synth', sound: 'synth', bonus: 'Neon grid pulse on level-ups' },
  { id: 'space', name: 'Deep Space', rarity: 'epic', map: 'space', shell: 'gold', trail: 'stardust', sound: 'space', bonus: 'Star burst on PERFECT bounces' },
  { id: 'vault', name: 'Gold Vault', rarity: 'legendary', map: 'vault', shell: 'aurora', trail: 'royal', sound: 'vault', bonus: 'Golden shatter on cracks, royal bounce flash' },
  { id: 'abyss', name: 'The Abyss', rarity: 'legendary', map: 'abyss', shell: 'prism', trail: 'aurora', sound: 'abyss', bonus: 'Aurora wave on PERFECTs and level-ups' },
];
export const setById = (id) => SETS.find((s) => s.id === id) || null;
export function setOf(kind, id) { return SETS.find((s) => s[kind] === id) || null; }
