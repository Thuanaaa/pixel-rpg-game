"use strict";

const RPG = (() => {
  const waves = [
    { hp: 3, speed: 48, patrols: [[280, 400], [465, 595]] },
    { hp: 4, speed: 55, patrols: [[690, 825], [875, 1010], [1070, 1205]] },
    { hp: 5, speed: 62, patrols: [[1320, 1465], [1545, 1690], [1790, 1950], [2050, 2270]] },
  ];
  const skill = { maxMana: 100, cost: 35, regen: 9, cooldown: 1.8, speed: 420, range: 175, damage: 2 };
  const elements = [
    { id: "fire", label: "Lửa", hint: "Nổ lan khi chạm quái hoặc hết tầm; gây cháy", radius: 38, duration: 1.3, burnAt: 0.7, colors: ["#ad4530", "#ff985b", "#ffe0a0"] },
    { id: "ice", label: "Băng", hint: "Đóng băng: bất động 1,2s", duration: 1.2, immobilized: true, force: 0, colors: ["#456c9e", "#87cced", "#dbf5ff"] },
    { id: "shock", label: "Sét", hint: "Giật: choáng + đẩy lùi", duration: 0.55, immobilized: true, force: 300, colors: ["#6653a8", "#b4a4f9", "#eee2ff"] },
    { id: "shadow", label: "Hắc ám", hint: "Nổ lan khi chạm quái hoặc hết tầm; làm chậm 60%", radius: 48, duration: 2.2, speed: 0.4, colors: ["#513465", "#b886d5", "#eed1f9"] },
    { id: "holy", label: "Thánh", hint: "Ấn: đòn J kế tiếp +1 sát thương", duration: 4, colors: ["#a87b3a", "#edc569", "#fff1bd"] },
  ];
  const storageKey = "loi-mon-rung-suong.records";
  const points = { kill: 100, coin: 25 };

  function loadBest() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      const valid = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
      return { bestWave: valid(saved?.bestWave), bestScore: valid(saved?.bestScore) };
    } catch {
      return { bestWave: 0, bestScore: 0 };
    }
  }

  function record(best, wave, score) {
    if (wave <= best.bestWave && score <= best.bestScore) return;
    best.bestWave = Math.max(best.bestWave, wave);
    best.bestScore = Math.max(best.bestScore, score);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(best));
    } catch {
      // Keep the session record even if storage is unavailable.
    }
  }

  function cast(actor, ground, element) {
    if (actor.mana < skill.cost || actor.cooldown > 0) return null;
    actor.mana -= skill.cost;
    actor.cooldown = skill.cooldown;
    // K always travels along the ground, including when cast in midair.
    const x = actor.x + actor.dir * 12;
    return { x, origin: x, y: ground - 9, dir: actor.dir, halfHeight: 8,
      remaining: skill.range, targets: new Set(), element };
  }

  function advanceSlash(slash, dt) {
    const previous = slash.x;
    const travel = Math.min(slash.remaining, skill.speed * dt);
    slash.x += travel * slash.dir;
    slash.remaining -= travel;
    return { left: Math.min(previous, slash.x) - 8, right: Math.max(previous, slash.x) + 8,
      top: slash.y - slash.halfHeight, bottom: slash.y + slash.halfHeight + 1 };
  }

  function applyStatus(mob, element) {
    mob.status = mob.hp && element ? { element, age: 0, burned: false } : null;
  }

  function tickStatus(mob, dt) {
    const status = mob.status;
    if (!mob.hp || !status) return 0;
    const { element } = status;
    status.age += dt;
    const burn = !status.burned && element.burnAt !== undefined && status.age >= element.burnAt;
    if (burn) status.burned = true;
    if (status.age >= element.duration) mob.status = null;
    return Number(burn);
  }

  function dropFor(mob, roll = Math.random()) {
    const type = roll < 0.30 ? "potion" : roll < 0.75 ? "coin" : null;
    return type ? { type, x: mob.x, y: mob.y, width: 14, height: 15 } : null;
  }

  return { waves, skill, elements, points, loadBest, record, cast, advanceSlash, applyStatus, tickStatus, dropFor };
})();