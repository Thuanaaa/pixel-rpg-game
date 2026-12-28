export const comboKeys = { KeyZ: "forward", KeyX: "ring", KeyC: "strike" };
export const comboCosts = { forward: 26, ring: 34, strike: 44 };

// Times refer to the PixelFX timeline; startAt skips part of a gallery wind-up.
export const elementCombos = {
  fire: {
    forward: { label: "Hỏa Long Tức", reach: 142, hit: 0.06, sweep: 0.26, end: 1.68, fx: [
      { name: "fire/fire-breath", dx: 10, dy: -21, scale: 1.3, lifetime: 1.64, fadeOut: 0.38 },
    ] },
    ring: { label: "Vòng Hỏa Ngục", reach: 93, hit: 0.32, sweep: 0.75, curve: 3, end: 3.9, fx: [
      { name: "fire/fire-ring", reach: 93 },
    ] },
    strike: { label: "Hỏa Trụ", reach: 39, hit: 0.42, end: 3.4, fx: [
      { name: "fire/flame-pillar", height: 136, scale: 1.35, startAt: 0.13, lifetime: 3.2 },
      { name: "fire/fire-tornado", scale: 1.2, opacity: 0.48, delay: 0.44, lifetime: 1.25 },
    ] },
  },
  ice: {
    forward: { label: "Băng Thứ Liên Hoàn", reach: 172, hit: 0.04, sweep: 0.44, curve: 1.7, end: 3, fx: [
      { name: "ice/ice-spikes", reach: 172, height: 62 },
    ] },
    ring: { label: "Băng Hoa Bùng Nổ", reach: 101, hit: 0.42, sweep: 0.62, curve: 3, end: 3.4, fx: [
      { name: "ice/frost-nova", reach: 101 },
      { name: "ice/snowflake-burst", dy: -20, delay: 0.45, opacity: 0.65, lifetime: 1.4 },
    ] },
    strike: { label: "Thiên Băng", reach: 42, hit: 0.72, end: 3.2, fx: [
      { name: "ice/blizzard-vortex", height: 84, scale: 1.55, opacity: 0.94,
        fadeIn: 0.24, fadeOut: 0.62, lifetime: 3.2 },
      { name: "ice/snowflake-burst", dy: -26, delay: 0.72, scale: 1.25, opacity: 0.85, lifetime: 1.4 },
    ] },
  },
  shock: {
    forward: { label: "Sét Dây Chuyền", reach: 166, end: 1.8, chain: true, fx: [
      { name: "lightning/chain-lightning" },
    ] },
    ring: { label: "Lôi Chấn", reach: 108, hit: 0.12, sweep: 0.5, curve: 3, end: 1.9, fx: [
      { name: "lightning/thunderclap", reach: 108, actor: { mask: { w: 0, h: 0 }, x: 0, y: 0 } },
      { name: "lightning/ball-lightning", dy: -35, opacity: 0.75, lifetime: 0.7 },
    ] },
    strike: { label: "Thiên Lôi Tam Kích", reach: 43, hit: 0.51, pulses: [0, 0.28, 0.5], end: 2.75, fx: [
      { name: "lightning/lightning-strike", startAt: 0.25, lifetime: 2.75 },
      { name: "lightning/storm-cloud", dy: -45, scale: 1.1, opacity: 0.72, lifetime: 1.28 },
    ] },
  },
  holy: {
    forward: { label: "Nhật Luân", reach: 160, hit: 0.06, sweep: 0.46, end: 0.62, fx: [
      { name: "holy/sunburst", moving: true, dy: -22, scale: 1.25, lifetime: 0.6 },
      { name: "holy/feather-burst", dy: -16, opacity: 0.62, lifetime: 0.6 },
    ] },
    ring: { label: "Thánh Vực Hồi Phục", reach: 94, hit: 0.3, sweep: 0.65, curve: 3, heal: true, end: 2.9, fx: [
      { name: "holy/heal-aoe", reach: 94 },
      { name: "holy/blessing", caster: true, opacity: 0.8, lifetime: 1.55 },
    ] },
    strike: { label: "Phán Quyết Thiên Quang", reach: 52, hit: 0.56, end: 3.4, fx: [
      { name: "holy/holy-pillar", startAt: 0.1, lifetime: 3.4 },
      { name: "holy/smite", delay: 0.22, startAt: 0.2, opacity: 0.65, lifetime: 1.6 },
    ] },
  },
  shadow: {
    forward: { label: "Đoạt Hồn", reach: 150, hit: 0.14, sweep: 0.34, pull: true, end: 1.25, fx: [
      { name: "shadow/soul-drain", dy: 8, startAt: 0.55, lifetime: 1.2 },
    ] },
    ring: { label: "Phong Ấn Hắc Ám", reach: 78, hit: 0.58, seal: 3, end: 3.6, fx: [
      { name: "shadow/hex-sigil", dy: 50, scale: 2.2, startAt: 0.32, timeRate: 1.05, lifetime: 3.6 },
    ] },
    strike: { label: "Vực Sâu Hắc Ám", reach: 62, hit: 0.65, pull: true, end: 3.2, fx: [
      { name: "shadow/shadow-tendrils", scale: 1.4 },
      { name: "shadow/black-hole", opacity: 0.9, scale: 1.1, lifetime: 1.65 },
    ] },
  },
};

export const chainTiming = { first: 0.17, gap: 0.075, reach: 92, count: 3 };