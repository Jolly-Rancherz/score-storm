// Cosmetic sound packs (0.5): a cohesive set of synthesised effects per pack for hop, bounce, close/perfect, glow bit,
// shell gained, shell crack, death and new best. Richness escalates by tier. All packs go through the game's own
// sound engine, so volume and mute settings apply. Kept soft: short envelopes, no harsh square/saw leads.
//
// Each event is a list of "voices": [wave, semitone from the pack's root, start offset s, length s, volume]
// plus an optional noise burst [filterStart Hz, filterEnd Hz, length s, volume].
export const SOUND_PACKS = [
  { id: 'classic', rarity: 'starter', name: 'Neon Classic', blurb: 'The original neon sounds.', source: { type: 'free' }, cols: ['#19E6FF', '#FFD23F'], root: 0, bright: 0 },
  { id: 'sea', rarity: 'common', name: 'Tidepool', blurb: 'Soft watery bloops.', source: { type: 'run', key: 'bestCombo', goal: 5 }, cols: ['#3FE0FF', '#7DF0FF'], root: -2, style: 'bubble' },
  { id: 'desert', rarity: 'common', name: 'Dune Drums', blurb: 'Warm, woody taps.', source: { type: 'run', key: 'bestScore', goal: 400 }, cols: ['#FF9A5C', '#FFC46B'], root: -5, style: 'wood' },
  { id: 'frost', rarity: 'uncommon', name: 'Ice Chimes', blurb: 'Crystalline chimes.', source: { type: 'run', key: 'bestCombo', goal: 6 }, cols: ['#BDEBFF', '#E6F7FF'], root: 5, style: 'chime' },
  { id: 'jungle', rarity: 'uncommon', name: 'Jungle Drums', blurb: 'Hand drums and marimba.', source: { type: 'run', key: 'bestScore', goal: 600 }, cols: ['#7CFF9A', '#D6FF4D'], root: -3, style: 'marimba' },
  { id: 'candy', rarity: 'rare', name: 'Sugar Pop', blurb: 'Playful pops and plinks.', source: { type: 'run', key: 'bestCombo', goal: 7 }, cols: ['#FF8FE0', '#FFD23F'], root: 3, style: 'pop' },
  { id: 'lava', rarity: 'rare', name: 'Magma Rumble', blurb: 'Deep, glowing thumps.', source: { type: 'run', key: 'bestPerfectStreak', goal: 3 }, cols: ['#FF7A3D', '#FFD23F'], root: -12, style: 'rumble' },
  { id: 'synth', rarity: 'epic', name: 'Synthwave Keys', blurb: 'Retro synth chords.', source: { type: 'run', key: 'bestCombo', goal: 8 }, cols: ['#FF5CD6', '#9A6BFF'], root: 0, style: 'synth' },
  { id: 'space', rarity: 'epic', name: 'Cosmic Bells', blurb: 'Airy bells with a long shimmer.', source: { type: 'run', key: 'bestScore', goal: 1200 }, cols: ['#9A8CFF', '#7DF0FF'], root: 7, style: 'bell' },
  { id: 'vault', rarity: 'legendary', name: 'Golden Orchestra', blurb: 'Layered brass and strings.', source: { type: 'run', key: 'bestCombo', goal: 9 }, cols: ['#FFD76A', '#FFFFFF'], root: -1, style: 'orchestra' },
  { id: 'abyss', rarity: 'legendary', name: 'Abyssal Choir', blurb: 'A deep choir with glassy highs.', source: { type: 'run', key: 'bestPerfectStreak', goal: 4 }, cols: ['#B46BFF', '#5CFFB0'], root: -7, style: 'choir' },
];
SOUND_PACKS.forEach((x) => { x.kind = 'sound'; });
export const packById = (id) => SOUND_PACKS.find((p) => p.id === id) || SOUND_PACKS[0];

// Note patterns per event and style (semitone offsets). Soft waves only: sine / triangle.
const P = {
  bubble: { hop: [0, 5], bounce: [0], graze: [7, 12], perfect: [7, 12, 16], bit: [12, 16], shell: [0, 4, 7, 12], crack: [12, 7, 3], death: [0, -5], best: [0, 4, 7, 12, 16], wave: 'sine' },
  wood: { hop: [0], bounce: [-5], graze: [4, 7], perfect: [4, 7, 11], bit: [7, 11], shell: [0, 5, 9], crack: [0, -3], death: [-5, -12], best: [0, 5, 9, 12], wave: 'triangle' },
  chime: { hop: [12], bounce: [7], graze: [12, 16], perfect: [12, 16, 19], bit: [19, 24], shell: [12, 16, 19, 24], crack: [24, 19, 12], death: [7, 0], best: [12, 16, 19, 24, 28], wave: 'sine' },
  marimba: { hop: [0, 4], bounce: [0], graze: [4, 9], perfect: [4, 9, 12], bit: [9, 12], shell: [0, 4, 7, 11], crack: [7, 2], death: [0, -7], best: [0, 4, 7, 11, 12], wave: 'triangle' },
  pop: { hop: [0, 7], bounce: [5], graze: [7, 12], perfect: [12, 16, 19], bit: [16, 19], shell: [7, 12, 16, 19], crack: [19, 12, 7], death: [5, -2], best: [7, 12, 16, 19, 24], wave: 'sine' },
  rumble: { hop: [12], bounce: [0], graze: [12, 15], perfect: [12, 15, 19], bit: [12, 19], shell: [0, 7, 12], crack: [12, 6, 0], death: [0, -5, -12], best: [0, 7, 12, 15, 19], wave: 'triangle' },
  synth: { hop: [0, 7], bounce: [0], graze: [7, 10], perfect: [7, 10, 14], bit: [12, 14], shell: [0, 3, 7, 10], crack: [10, 3], death: [0, -5], best: [0, 3, 7, 10, 14], wave: 'triangle' },
  bell: { hop: [12], bounce: [5], graze: [12, 17], perfect: [12, 17, 21], bit: [17, 24], shell: [5, 12, 17, 21], crack: [21, 17, 12], death: [5, -7], best: [5, 12, 17, 21, 24], wave: 'sine' },
  orchestra: { hop: [0, 7, 12], bounce: [0, 7], graze: [7, 12, 16], perfect: [7, 12, 16, 19], bit: [12, 16, 19], shell: [0, 4, 7, 12, 16], crack: [12, 7, 4, 0], death: [0, -3, -7], best: [0, 4, 7, 12, 16, 19], wave: 'triangle' },
  choir: { hop: [0, 7], bounce: [0], graze: [7, 12], perfect: [7, 12, 15, 19], bit: [12, 15], shell: [0, 7, 12, 15, 19], crack: [19, 15, 12], death: [-5, -12], best: [0, 7, 12, 15, 19, 24], wave: 'sine' },
};

/** Plays one event of a pack on the Sound engine. Returns false for the default pack (caller plays the classic sound). */
export function playPack(sound, pack, event, opt = {}) {
  if (!pack || !pack.style || !P[pack.style] || !sound.live) return false;
  const def = P[pack.style], notes = def[event];
  if (!notes) return false;
  const base = 60 + (pack.root || 0) + (opt.pitch || 0);
  const vol = { hop: 0.1, bounce: 0.16, graze: 0.26, perfect: 0.3, bit: 0.24, shell: 0.18, crack: 0.2, death: 0.32, best: 0.24 }[event] || 0.2;
  const len = { hop: 0.09, bounce: 0.12, graze: 0.2, perfect: 0.26, bit: 0.22, shell: 0.32, crack: 0.22, death: 0.6, best: 0.32 }[event] || 0.2;
  const gap = { shell: 0.05, best: 0.08, crack: 0.04, death: 0.12 }[event] ?? 0.045;
  notes.forEach((n, i) => {
    const f = 440 * Math.pow(2, (base + n - 69) / 12);
    sound.tone(def.wave, f, event === 'death' ? f * 0.6 : f, len, vol / Math.sqrt(notes.length > 3 ? 2 : 1), i * gap);
    if (pack.style === 'bell' || pack.style === 'chime') sound.tone('sine', f * 2.01, f * 2, len * 0.6, vol * 0.18, i * gap);
    if (pack.style === 'orchestra' || pack.style === 'choir') sound.tone('sine', f * 0.5, f * 0.5, len * 1.2, vol * 0.35, i * gap);
  });
  if (event === 'crack') sound.burst(pack.style === 'rumble' ? 900 : 3000, 400, 1.2, 0.14, 0.22, 'bandpass');
  if (event === 'death') sound.burst(1600, 60, 0.5, 0.5, 0.45);
  return true;
}
