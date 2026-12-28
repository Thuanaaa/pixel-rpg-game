export const meleeFx = {
  swing: { name: "melee/sword-slash", radius: 37 },
  impact: { name: "impacts/hit-spark", height: 12 },
};

const electric = ["#160c38", "#352379", "#6450d2", "#a090ff", "#dfd5ff", "#ffffff"];
const frost = ["#142446", "#265796", "#48a6da", "#9ce6ff", "#e9faff", "#ffffff"];
const gold = ["#47220e", "#905116", "#d89124", "#ffe166", "#fff3b4", "#ffffff"];

// Use the individual projectile stages from fireball-throw and ice-lance-throw,
// not the demo sequences, which have their own target positions and timing.
export const skillFx = {
  fire: {
    travel: { name: "fire/fireball", radius: 3, speed: 210 },
    impact: { name: "impacts/crit-hit", height: 8 },
    finish: { name: "explosions/small-explosion", size: 0.22, lifetime: 0.24 },
  },
  ice: {
    travel: { name: "ice/ice-lance", length: 14 },
    impact: { name: "impacts/hit-spark", height: 8, palette: frost },
    finish: { name: "explosions/plasma-explosion", palette: frost, accent: frost, lift: 9, light: 0.3, lifetime: 0.22 },
  },
  shock: {
    travel: { name: "projectiles/laser-bolt", length: 12, palette: electric },
    impact: { name: "impacts/bullet-impact", height: 8, palette: electric },
    finish: { name: "lightning/thunderclap", reach: 17, light: 0.35, lifetime: 0.20 },
  },
  holy: {
    travel: { name: "projectiles/bullet-tracer", length: 11, speed: 210, palette: gold },
    impact: { name: "impacts/parry", height: 8 },
    finish: { name: "explosions/firework-burst", palette: gold, startAt: 0.42, lift: 12, light: 0.35, lifetime: 0.20 },
  },
  shadow: {
    travel: { name: "projectiles/plasma-shot", scale: 2, size: 5, speed: 210, palette: ["#1b0a27", "#4e2567", "#9c5cb4", "#edb6fa"] },
    impact: { name: "impacts/blunt-hit", height: 12, palette: ["#1b0a27", "#593572", "#b67cce", "#f7dbff"] },
    finish: { name: "explosions/implosion", lift: 16, light: 0.55 },
  },
};