// Asset keys are relative to the project's fx/ directory. x is along facing;
// nativeX/nativeY correct gallery anchors before scaling to world pixels.
export const shadowVortex = { duration: 1.4, pulses: [0.4, 0.8, 1.2], pullSpeed: 220 };
export const swordChargeDuration = 5;

export const chargedFx = {
  fire: {
    aura: [{ name: "fire/fire-tornado", height: 51, opacity: 0.93 }],
    chargeCast: [{ name: "fire/fire-tornado", y: 12, height: 27 }],
    chargeImpact: [
      { name: "explosions/big-explosion", y: 10, lifetime: 0.48, timeRate: 4 },
      { name: "fire/fire-ring", y: 12, reach: 34, opacity: 0.64, lifetime: 0.36, timeRate: 3 },
    ],
  },
  ice: {
    aura: [{ name: "ice/blizzard-vortex", height: 34, opacity: 0.66 }],
    chargeCast: [
      { name: "ice/ice-lance", x: -15, y: -9, length: 23, opacity: 0.76 },
      { name: "ice/ice-lance", x: -11, y: 8, length: 24, opacity: 0.78, startAt: 0.16 },
      { name: "ice/ice-lance", length: 29 },
    ],
    chargeImpact: [{ name: "ice/ice-shatter", y: 12, startAt: 0.56, lifetime: 1.15, timeRate: 1.75 }],
  },
  // Gameplay IDs remain shock/shadow, including their Tap K mappings.
  shock: {
    aura: [{ name: "lightning/electrified", sword: true }],
    sword: [{ name: "lightning/electrified", sword: true, fadeOut: 0.45 }],
  },
  shadow: {
    aura: [{ name: "shadow/shadow-flames", opacity: 0.75 }],
    chargeCast: [
      { name: "shadow/hex-sigil", x: -26, y: 7, nativeY: 50, stretchX: 0.6,
        stretchY: 0.36, startAt: 1.85, timeRate: 0.42, opacity: 0.72 },
      { name: "shadow/hex-sigil", x: -4, y: -5, nativeY: 50, stretchX: 0.72,
        stretchY: 0.42, startAt: 2.12, timeRate: 0.42 },
    ],
    chargeImpact: [{ name: "shadow/black-hole", scale: 1.25, nativeY: 70,
      lifetime: shadowVortex.duration, fadeOut: 0.27 }],
  },
  holy: {
    aura: [{ name: "holy/blessing", stretchY: 0.55, opacity: 0.68 }],
    chargeCast: [{ name: "holy/holy-pillar", x: -74, quarterTurn: true,
      stretchX: 0.22, stretchY: 0.35, startAt: 0.74, timeRate: 0.8 }],
    chargeImpact: [
      { name: "holy/sunburst", stretchX: 0.86, stretchY: 0.68, opacity: 0.68, lifetime: 0.20 },
      { name: "holy/smite", y: 12, startAt: 0.49, lifetime: 0.48, timeRate: 3 },
    ],
  },
};

export const chargeFlash = "impacts/crit-hit";

export function chargedKProfile(ratio) {
  return { ratio, tier: ratio >= 0.9 ? 2 : Number(ratio >= 0.5),
    scale: 2.15 + 1.1 * ratio, halfWidth: 10 + 8 * ratio, halfHeight: 10 + 6 * ratio,
    blastScale: 1.25 + 0.85 * ratio };
}