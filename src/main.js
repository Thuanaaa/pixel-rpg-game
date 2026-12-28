"use strict";

import { meleeFx, skillFx } from "./combat-fx.js";
import { createFxManager, fxReady } from "./fx-manager.js";
import { chargedKProfile, shadowVortex, swordChargeDuration } from "./charged-k.js";
import { chainTiming, comboCosts, comboKeys, elementCombos } from "./element-combos.js";
import { mapWeather, startMapWeather } from "./map-weather.js";

const canvas = document.querySelector("#game");
const message = document.querySelector("#message");
const gameOver = document.querySelector("#game-over");
const gameOverScore = document.querySelector("#game-over-score");
const restart = document.querySelector("#restart");
const elementHint = document.querySelector("#element-hint");
const comboHint = document.querySelector("#combo-hint");
const weatherHint = document.querySelector("#weather-hint");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
const flashCanvas = document.createElement("canvas");
flashCanvas.width = 96;
flashCanvas.height = 80;
const flashCtx = flashCanvas.getContext("2d");

const { width: WIDTH, height: HEIGHT } = canvas;
const pixelFx = createFxManager(WIDTH, HEIGHT);
let themeIndex = 0;
const GROUND = 224;
const WORLD = 2480;
const GRAVITY = 820;
const SPEED = 150;
const JUMP = 310;
const ATTACK_FPS = 18;
const ATTACK_FRAMES = 8;
const PLAYER_HP = 5;
const PLAYER_IFRAME = 1;
const BOAR_IFRAME = 0.22;
const WAVE_BREAK = 2;
const { skill, elements } = RPG;
const elementKeys = ["fire", "ice", "shock", "holy", "shadow"].map((id) => elements.findIndex((element) => element.id === id));
const CAST_TIME = 4 / ATTACK_FPS;
const CHARGE_MIN = 0.35;
const CHARGE_MAX = 3;
const CHARGE_MIN_SURCHARGE = 5;
const CHARGE_EXTRA_MANA = 30;
const CHARGE_SHAKE_TIME = 0.16;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const chargeProgress = (time) => clamp((time - CHARGE_MIN) / (CHARGE_MAX - CHARGE_MIN), 0, 1);

const paths = {
  sky: "Background/Background.png",
  tree: "Trees/Green-Tree.png",
  ground: "Assets/Tiles.png",
  hud: "HUD/Base-01.png",
  idle: "Character/Idle/Idle-Sheet.png",
  run: "Character/Run/Run-Sheet.png",
  jump: "Character/Jumlp-All/Jump-All-Sheet.png",
  attack: "Character/Attack-01/Attack-01-Sheet.png",
  dead: "Character/Dead/Dead-Sheet.png",
  boar: "Mob/Boar/Walk/Walk-Base-Sheet.png",
  hit: "Mob/Boar/Hit-Vanish/Hit-Sheet.png",
};

// Frame width/height, then the anchor relative to the frame's top left.
const sprites = {
  idle: [64, 80, 32, 64],
  run: [80, 80, 44, 66],
  jump: [64, 64, 23, 64],
  attack: [96, 80, 45, 64],
  dead: [80, 64, 29, 48],
  boar: [48, 32, 23, 32],
  hit: [48, 32, 23, 32],
};

// Hilt and tip offsets from the feet in right-facing frames. When the blade
// is painted as a white slash smear, follow the smear out from the gold hilt.
const swordBlades = {
  idle: [[4, -17, 22, -9]],
  run: [[-5, -17, 13, 1], [-5, -18, 13, 0], [-5, -16, 13, 2], [-4, -17, 14, 1],
    [-4, -18, 14, 0], [-4, -19, 14, -1], [-4, -16, 14, 2], [-5, -17, 13, 1]],
  jump: [[6, -10, 23, -3], [5, -14, 22, -7], [-6, -23, -8, -4], [-9, -27, -16, -10],
    [-9, -28, -16, -11], [-8, -30, -13, -13], [-8, -26, -13, -9], [-7, -26, -9, -9],
    [-8, -30, -6, -12], [-5, -25, 0, -10], [-3, -25, 4, -9], [-4, -25, 3, -9],
    [-3, -23, 14, -6], [6, -18, 23, -11], [6, -14, 23, -7]],
  attack: [[1, -18, 22, -10], [19, -42, 30, -50], [19, -41, 6, -56],
    [-7, -42, -13, -47], [-7, -42, -13, -47], [-11, -21, -22, -7],
    [-11, -22, -29, -16], [-3, -22, -35, -11]],
};

const controls = new Set(["KeyA", "KeyD", "ArrowLeft", "ArrowRight", "KeyW", "Space", "KeyJ", "KeyK", "KeyR", "KeyV", ...Object.keys(comboKeys)]);
const keys = new Set();
const pressed = new Set();
const art = {};
const best = RPG.loadBest();
let player, mobs, camera, run;
let chargeShake = 0;
let weatherEnabled = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
let stopWeather;

function refreshWeather() {
  stopWeather?.();
  stopWeather = weatherEnabled ? startMapWeather(pixelFx, run.wave, WIDTH, GROUND) : null;
  weatherHint.textContent = weatherEnabled ? mapWeather[run.wave - 1].label : "Đang tắt";
}

function startWave(number) {
  const { hp, speed, patrols } = RPG.waves[number - 1];
  run.wave = number;
  run.remaining = patrols.length;
  run.banner = 1.4;
  run.nextWave = 0;
  refreshWeather();
  player.targets.clear();
  clearSlashes();
  mobs = patrols.map(([min, max], i) => ({
    ...Combat.fighter(hp, 32, 24), min, max, speed, x: (min + max) / 2, y: GROUND,
    dir: i % 2 ? 1 : -1, clock: 0, death: 0, status: null, sealTime: 0,
  }));
  RPG.record(best, number, run.score);
}

function reset() {
  const wasGameOver = !gameOver.hidden;
  FX.reset();
  pixelFx.reset();
  chargeShake = 0;
  player = {
    ...Combat.fighter(PLAYER_HP, 20, 42), x: 90, y: GROUND, vy: 0, grounded: true,
    dir: 1, moving: false, clock: 0, attack: -1, targets: new Set(), death: 0,
    mana: skill.maxMana, cooldown: 0, cast: 0, swordCharge: 0, swordBlade: [4, -17, 22, -9],
    chargeStarted: null, releasedCharge: null, queuedCombo: null, chargeTime: 0, manaWarning: 0,
  };
  run = { score: 0, kills: 0, drops: [], cleared: false };
  startWave(1);
  camera = 0;
  keys.clear();
  pressed.clear();
  gameOver.hidden = true;
  if (wasGameOver) canvas.focus({ preventScroll: true });
}

function selectElement(index) {
  themeIndex = index;
  const { label, hint } = elements[index];
  elementHint.textContent = `${label} — ${hint}`;
  comboHint.textContent = Object.entries(comboKeys).map(([code, slot]) =>
    `K + ${code.at(-1)}: ${elementCombos[elements[index].id][slot].label} (${comboCosts[slot]} MP)`).join(" · ");
}

selectElement(themeIndex);
restart.addEventListener("click", reset);
window.addEventListener("keydown", (event) => {
  const themeKey = /^(?:Digit|Numpad)([1-5])$/.exec(event.code);
  if (themeKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    selectElement(elementKeys[Number(themeKey[1]) - 1]);
    return;
  }
  if (!controls.has(event.code)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target === restart && event.code === "Space") return;
  event.preventDefault();
  if (event.code === "KeyK") {
    if (!event.repeat && !keys.has(event.code) && player?.hp) player.chargeStarted = event.timeStamp;
    keys.add(event.code);
    return;
  }
  const slot = comboKeys[event.code];
  if (slot) {
    if (!keys.has("KeyK") || event.repeat || keys.has(event.code) || !player?.hp) return;
    keys.add(event.code);
    cancelCharge(player, false);
    player.queuedCombo ??= { slot, element: elements[themeIndex] };
    return;
  }
  if (!event.repeat && !keys.has(event.code)) pressed.add(event.code);
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
  if (event.code !== "KeyK" || !player || player.chargeStarted === null) return;
  player.releasedCharge = clamp((event.timeStamp - player.chargeStarted) / 1000, 0, CHARGE_MAX);
  player.chargeStarted = null;
});
window.addEventListener("blur", () => {
  keys.clear();
  pressed.clear();
  if (player) cancelCharge(player);
});
canvas.addEventListener("pointerdown", (event) => {
  if (event.button === 0) pressed.add("KeyJ");
  if (event.button === 2) pressed.add("KeyK");
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

function movePlayer(p, dx, dt) {
  p.x = clamp(p.x + dx, 12, WORLD - 12);
  if (p.grounded) return;
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y >= GROUND) {
    p.y = GROUND;
    p.vy = 0;
    p.grounded = true;
  }
}

function moveMob(mob, dt) {
  const push = Combat.tick(mob, dt);
  mob.sealTime = Math.max(0, mob.sealTime - dt);
  const burn = RPG.tickStatus(mob, dt);
  if (burn) {
    // Damage over time should not reset or be blocked by hit invulnerability.
    mob.hp = Math.max(0, mob.hp - burn);
    FX.hit(mob.x, mob.y - 13, burn, elements[0].colors[1], false);
    if (mob.hp === 0) defeatMob(mob);
  }
  const element = mob.status?.element;
  if (mob.hp === 0) {
    mob.death += dt;
  } else if (mob.flash === 0 && !element?.immobilized && !run.vortices.some(({ area }) =>
    Combat.overlaps(area, Combat.body(mob)))) {
    const step = dt * (element?.speed ?? 1);
    mob.clock += step;
    if (mob.x <= mob.min) mob.dir = 1;
    else if (mob.x >= mob.max) mob.dir = -1;
    mob.x = mob.dir > 0 ? Math.min(mob.max, mob.x + mob.speed * step) : Math.max(mob.min, mob.x - mob.speed * step);
  }
  mob.x = clamp(mob.x + push, 16, WORLD - 16);
}

function defeatMob(mob) {
  mob.status = null;
  mob.sealTime = 0;
  run.kills++;
  run.remaining--;
  run.score += RPG.points.kill;
  const drop = RPG.dropFor(mob);
  if (drop) run.drops.push(drop);
  RPG.record(best, run.wave, run.score);
}

function playCombatFx(action, phase, x, y, options) {
  const asset = (action === "melee" ? meleeFx : skillFx[action])?.[phase];
  if (!asset) throw new Error(`[PixelFX] Thiếu mapping: ${action}/${phase}`);
  const { name, lift = 0, ...style } = asset;
  return pixelFx.play(name, x, y - lift, { ...style, ...options });
}

function finishSlash(slash, x) {
  slash.stopFx?.();
  playCombatFx(slash.element.id, "finish", x, slash.y + slash.halfHeight + 1, { dir: slash.dir });
}

function clearSlashes() {
  for (const slash of run.slashes ?? []) slash.stopFx?.();
  run.slashes = [];
  for (const shot of run.chargedShots ?? []) shot.stopFx?.();
  run.chargedShots = [];
  for (const vortex of run.vortices ?? []) vortex.stopFx?.();
  run.vortices = [];
  for (const combo of run.combos ?? []) combo.stops.forEach((stop) => stop());
  run.combos = [];
}

function hitMob(mob, amount, direction, force, element = null, chargeScale = 0) {
  const hp = mob.hp;
  const marked = !element && mob.status?.element.id === "holy";
  const colors = element?.colors ?? (marked ? mob.status.element.colors : null);
  const impact = chargeScale ? Math.max(force, element?.force ?? 0) * chargeScale
    : element?.force ?? (mob.status?.element.id === "ice" && !element ? 0 : force);
  if (!Combat.damage(mob, amount + Number(marked), direction, impact, BOAR_IFRAME)) return false;
  const dealt = hp - mob.hp;
  FX.hit(mob.x, mob.y - 13, chargeScale ? Number(dealt.toFixed(1)) : dealt, colors?.[1], false);
  if (!chargeScale) playCombatFx(element?.id ?? "melee", "impact", mob.x, mob.y, { dir: direction });
  if (mob.hp === 0) {
    defeatMob(mob);
  } else if (element || marked) {
    RPG.applyStatus(mob, element);
  }
  return true;
}

function detonate(slash, x) {
  const { element } = slash;
  const ground = slash.y + slash.halfHeight + 1;
  const area = { left: x - element.radius, right: x + element.radius, top: ground - 22, bottom: ground };
  for (const mob of mobs) {
    if (!Combat.overlaps(area, Combat.body(mob))) continue;
    hitMob(mob, skill.damage, Math.sign(mob.x - x) || slash.dir, 120, element);
  }
}

function updateSlashes(dt) {
  run.slashes = run.slashes.filter((slash) => {
    const previous = slash.x;
    const box = RPG.advanceSlash(slash, dt);
    const finished = slash.remaining <= 0 || slash.x <= 0 || slash.x >= WORLD;
    if (slash.element.radius) {
      let first = null;
      let nearest = Infinity;
      for (const mob of mobs) {
        if (!mob.hp) continue;
        const body = Combat.body(mob);
        if (!Combat.overlaps(box, body)) continue;
        const edge = slash.dir > 0 ? body.left : body.right;
        const distance = Math.max(0, (edge - previous) * slash.dir - 8);
        if (distance >= nearest) continue;
        first = mob;
        nearest = distance;
      }
      if (!first && !finished) return true;
      const x = first?.x ?? clamp(slash.x, 0, WORLD);
      detonate(slash, x);
      finishSlash(slash, x);
      return false;
    }
    for (const mob of mobs) {
      if (slash.targets.has(mob) || !Combat.overlaps(box, Combat.body(mob))) continue;
      if (hitMob(mob, skill.damage, slash.dir, 120, slash.element)) slash.targets.add(mob);
    }
    if (finished) finishSlash(slash, clamp(slash.x, 0, WORLD));
    return !finished;
  });
}

function updateChargedShots(dt) {
  run.chargedShots = run.chargedShots.filter((shot) => {
    const { x, y, dir, scale, element } = shot;
    const wall = Math.max(0, dir > 0 ? WORLD - x : x);
    const limit = Math.min(wall, shot.remaining);
    const step = Math.min(Math.abs(shot.vx) * dt, limit);
    const end = x + dir * step;
    const half = shot.halfWidth;
    const sweep = { left: Math.min(x, end) - half, right: Math.max(x, end) + half,
      top: y - shot.halfHeight, bottom: y + shot.halfHeight };
    let contact = Infinity;
    for (const mob of mobs) {
      if (!mob.hp) continue;
      const body = Combat.body(mob);
      if (!Combat.overlaps(sweep, body)) continue;
      const edge = dir > 0 ? body.left : body.right;
      contact = Math.min(contact, Math.max(0, (edge - x) * dir - half));
    }
    if (contact === Infinity && step < limit) {
      shot.x = end;
      shot.remaining -= step;
      return true;
    }

    const isVortex = element.id === "shadow";
    // Keep the vortex core at a point boars can reach, even on a wall impact.
    const inset = isVortex ? 16 : 0;
    const impactX = clamp(x + dir * Math.min(step, contact), inset, WORLD - inset);
    shot.stopFx?.();
    const radius = (element.radius ?? 38) * shot.blastScale;
    const area = { left: impactX - radius, right: impactX + radius,
      top: y - 14 * shot.blastScale, bottom: y + Math.max(12, shot.halfHeight) };
    if (isVortex) {
      const stopFx = pixelFx.playCharged(element.id, "chargeImpact", impactX, y, { dir });
      run.vortices.push({ x: impactX, area, age: 0, pulse: 0, shot, stopFx });
      return false;
    }
    let hit = false;
    for (const mob of mobs) {
      if (mob.hp && Combat.overlaps(area, Combat.body(mob)) &&
          hitMob(mob, shot.damage, Math.sign(mob.x - impactX) || dir, 120, element, scale)) {
        pixelFx.playCharged(element.id, "chargeImpact", mob.x, mob.y - mob.height / 2, { dir, scale });
        hit = true;
      }
    }
    if (!hit) pixelFx.playCharged(element.id, "chargeImpact", impactX, y, { dir, scale });
    return false;
  });
}

function updateVortices(dt) {
  run.vortices = run.vortices.filter((vortex) => {
    const { x, area, shot } = vortex;
    const step = Math.min(dt, shadowVortex.duration - vortex.age);
    vortex.age += step;
    const targets = mobs.filter((mob) => mob.hp && Combat.overlaps(area, Combat.body(mob)));
    for (const mob of targets) {
      mob.knockback = 0;
      mob.x += clamp(x - mob.x, -shadowVortex.pullSpeed * step, shadowVortex.pullSpeed * step);
    }
    const { pulses } = shadowVortex;
    while (vortex.pulse < pulses.length && vortex.age >= pulses[vortex.pulse]) {
      vortex.pulse++;
      for (const mob of targets) hitMob(mob, shot.damage / pulses.length, 0, 0, shot.element, shot.scale);
    }
    if (vortex.age < shadowVortex.duration) return true;
    vortex.stopFx?.();
    return false;
  });
}

function updateProgress(p, dt) {
  const body = Combat.body(p);
  run.drops = run.drops.filter((drop) => {
    if (!Combat.overlaps(body, Combat.body(drop))) return true;
    if (drop.type === "potion") {
      if (p.hp === p.maxHp) return true;
      p.hp = Math.min(p.maxHp, p.hp + 2);
    } else {
      run.score += RPG.points.coin;
      RPG.record(best, run.wave, run.score);
    }
    pixelFx.play(drop.type === "potion" ? "pickups/heart-pickup" : "pickups/collect-burst",
      drop.x, drop.y - 10, { lifetime: 0.75 });
    return false;
  });

  run.banner = Math.max(0, run.banner - dt);
  if (run.remaining || run.cleared) return;
  if (run.wave === RPG.waves.length) {
    run.cleared = true;
  } else if (run.nextWave === 0) {
    run.nextWave = WAVE_BREAK;
  } else {
    run.nextWave -= dt;
    if (run.nextWave <= 0) startWave(run.wave + 1);
  }
}

function resolveCombat(p, dt) {
  const attackFrame = Math.floor(p.attack * ATTACK_FPS);
  const sword = Combat.sword(p, attackFrame);
  if (sword) {
    const swing = attackFrame === 1 ? 1 : 2;
    if (p.swing !== swing) {
      p.swing = swing;
      playCombatFx("melee", "swing", p.x, p.y, { dir: p.dir, follow: p, lifetime: 0.24 });
    }
    for (const mob of mobs) {
      if (p.targets.has(mob) || !Combat.overlaps(sword, Combat.body(mob))) continue;
      if (hitMob(mob, p.swordCharge > 0 ? 2 : 1, p.dir, 170)) p.targets.add(mob);
    }
  }

  updateSlashes(dt);
  updateVortices(dt);
  updateChargedShots(dt);
  updateCombos(dt);
  const body = Combat.body(p);
  for (const mob of mobs) {
    if (!mob.hp || mob.sealTime > 0 || mob.status?.element.immobilized || !Combat.overlaps(body, Combat.body(mob))) continue;
    if (!Combat.damage(p, 1, Math.sign(p.x - mob.x) || mob.dir, 260, PLAYER_IFRAME)) break;
    FX.hit(p.x, p.y - p.height / 2, 1, "#ff917b");
    p.attack = -1;
    p.cast = 0;
    cancelCharge(p);
    if (p.hp === 0) {
      p.stopSwordFx?.();
      clearSlashes();
      gameOverScore.textContent = `Wave ${run.wave} · ${run.kills} quái đã hạ · ${run.score} điểm`;
      gameOver.hidden = false;
      restart.focus({ preventScroll: true });
    }
    break;
  }
}

function castTapK(p) {
  const slash = RPG.cast(p, GROUND, elements[themeIndex]);
  if (!slash) return;
  p.cast = CAST_TIME;
  slash.stopFx = playCombatFx(slash.element.id, "travel", slash.x, slash.y - 3, {
    dir: slash.dir, follow: slash, lifetime: skill.range / skill.speed,
  });
  run.slashes.push(slash);
}

function castChargedK(p, time) {
  if (p.cooldown > 0) return;
  const minCost = skill.cost + CHARGE_MIN_SURCHARGE;
  if (p.mana < minCost) {
    p.manaWarning = 1;
    return;
  }
  const ratio = Math.min(chargeProgress(time), (p.mana - minCost) / CHARGE_EXTRA_MANA);
  const damage = skill.damage * (1.3 + 1.3 * ratio);
  const element = elements[themeIndex];
  const dir = p.dir;
  p.mana = Math.max(0, p.mana - (minCost + CHARGE_EXTRA_MANA * ratio));
  p.manaWarning = 0;
  p.cooldown = skill.cooldown;
  p.cast = CAST_TIME;
  if (element.id === "shock") {
    p.stopSwordFx?.();
    p.swordCharge = swordChargeDuration;
    p.stopSwordFx = pixelFx.playCharged("shock", "sword", p.x, p.y, { follow: p, lifetime: swordChargeDuration });
    return;
  }
  const x = p.x + dir * 26, y = p.y - 12;
  const speed = 300 + ratio * 140;
  const shot = { ...chargedKProfile(ratio), x, y, dir, vx: dir * speed, remaining: skill.range, damage, element };
  const flight = { dir, scale: shot.scale, follow: shot, lifetime: skill.range / speed };
  const echo = shot.tier > 0
    ? pixelFx.playCharged(element.id, "chargeCast", x - dir * 18, y - 8, { ...flight, opacity: 0.35 }) : null;
  const cast = pixelFx.playCharged(element.id, "chargeCast", x, y, flight);
  shot.stopFx = () => { echo?.(); cast?.(); };
  if (shot.tier === 2) {
    pixelFx.playCharged(element.id, "flash", p.x + dir * 15, y, { dir });
    chargeShake = CHARGE_SHAKE_TIME;
  }
  run.chargedShots.push(shot);
}

function cancelCharge(p, clearCombo = true) {
  p.chargeStarted = p.releasedCharge = null;
  if (clearCombo) p.queuedCombo = null;
  p.chargeTime = 0;
  pixelFx.setCharge(null);
}

function updateK(p, now, stunned) {
  const released = p.releasedCharge;
  const queued = p.queuedCombo;
  p.releasedCharge = null;
  p.queuedCombo = null;
  if (stunned) {
    cancelCharge(p);
    return;
  }

  p.chargeTime = p.chargeStarted === null ? 0 : clamp((now - p.chargeStarted) / 1000, 0, CHARGE_MAX);
  const charging = p.chargeTime >= CHARGE_MIN;
  pixelFx.setCharge(charging ? p : null, elements[themeIndex].id, chargeProgress(p.chargeTime));
  if (p.attack >= 0) return;
  if (queued) castCombo(p, queued);
  else if (released !== null && released >= CHARGE_MIN) castChargedK(p, released);
  else if (released !== null || pressed.has("KeyK")) castTapK(p);
}

function chainRoute(p, reach) {
  const candidates = mobs.filter((mob) => mob.hp);
  const route = [];
  let last = p;
  while (route.length < chainTiming.count) {
    const next = candidates.filter((mob) => !route.includes(mob) && (route.length
      ? Math.abs(mob.x - last.x) <= chainTiming.reach && mob.x !== last.x
      : (mob.x - p.x) * p.dir > 0 && Math.hypot(mob.x - p.x, mob.y - p.y) <= reach))
      .sort((a, b) => Math.abs(a.x - last.x) - Math.abs(b.x - last.x))[0];
    if (!next) break;
    route.push(next);
    last = next;
  }
  return route;
}

function playComboLayers(combo) {
  const { x, y, dir, p, config } = combo;
  while (combo.nextLayer < config.fx.length && combo.age >= (config.fx[combo.nextLayer].delay ?? 0)) {
    const { name, dx = 0, dy = 0, moving, caster, delay, ...style } = config.fx[combo.nextLayer++];
    const anchor = moving ? combo.projectile : caster ? p : combo;
    combo.stops.push(pixelFx.play(name, anchor.x + dx * dir, anchor.y + dy, {
      dir, ...style, ...(moving ? { follow: anchor } : {}), ...(config.chain ? {
        hand: [10, p.y - y - 19], targets: combo.points,
      } : {}),
    }));
  }
}

function castCombo(p, { slot, element }) {
  if (p.cooldown > 0 || p.cast > 0) return;
  const cost = comboCosts[slot];
  if (p.mana < cost) {
    p.manaWarning = 1;
    return;
  }
  const config = elementCombos[element.id][slot];
  const dir = p.dir;
  const aim = slot === "strike" ? mobs.filter((mob) => mob.hp && (mob.x - p.x) * dir >= 0 && Math.abs(mob.x - p.x) <= 210)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] : null;
  const x = slot === "strike" ? clamp(aim?.x ?? p.x + dir * 132, 8, WORLD - 8) : p.x;
  const combo = { slot, element, config, p, dir, x, y: GROUND, age: 0, nextLayer: 0, stops: [], targets: new Set(),
    projectile: { x: x + dir * 10, y: GROUND }, hop: 0, pulse: 0 };
  if (config.chain) {
    combo.route = chainRoute(p, config.reach);
    combo.points = combo.route.map((mob) => [(mob.x - x) * dir, mob.y - GROUND - mob.height / 2]);
    if (!combo.points.length) combo.points.push([(clamp(x + dir * 85, 0, WORLD) - x) * dir, -18]);
  }
  p.mana -= cost;
  p.manaWarning = 0;
  p.cooldown = skill.cooldown + (slot === "strike" ? 0.65 : 0);
  p.cast = CAST_TIME;
  p.comboLabel = config.label;
  p.comboBanner = 1.55;
  run.combos.push(combo);
  playComboLayers(combo);
}

function updateCombos(dt) {
  run.combos = run.combos.filter((combo) => {
    const { config, element, slot, dir, x, targets } = combo;
    combo.age += dt;
    playComboLayers(combo);
    if (config.chain) {
      for (const [i, mob] of combo.route.entries()) {
        if (!mob.hp) continue;
        combo.points[i][0] = (mob.x - x) * dir;
        combo.points[i][1] = mob.y - GROUND - mob.height / 2;
      }
      while (combo.hop < combo.route.length && combo.age >= chainTiming.first + combo.hop * chainTiming.gap) {
        hitMob(combo.route[combo.hop++], skill.damage, dir, 170, element);
      }
      return combo.age < config.end;
    }

    const elapsed = combo.age - config.hit;
    const progress = config.sweep ? clamp(elapsed / config.sweep, 0, 1) : 1;
    const reach = config.reach * (1 - (1 - progress) ** (config.curve ?? 1));
    if (slot === "forward") combo.projectile.x = x + dir * Math.min(config.reach, reach + 10);
    const pulses = config.pulses ?? [0];
    if (elapsed < 0) return true;
    while (combo.pulse < pulses.length && elapsed >= pulses[combo.pulse]) {
      const pulse = combo.pulse++;
      if (slot === "strike") chargeShake = CHARGE_SHAKE_TIME;
      if (config.heal && combo.p.hp) combo.p.hp = Math.min(combo.p.maxHp, combo.p.hp + 1);
      if (pulse) targets.clear();
      for (const mob of mobs) {
        if (config.sweep || !mob.hp || Math.abs(mob.x - x) > reach) continue;
        if (config.seal) mob.sealTime = config.seal;
        const side = Math.sign(mob.x - x) || dir;
        if (hitMob(mob, config.pulses ? (pulse ? 1 : 2) : slot === "strike" ? 3 : 2,
          config.pull ? -side : side, config.pull ? 210 : 140, element)) targets.add(mob);
      }
    }
    if (config.sweep && elapsed <= config.sweep + dt) {
      for (const mob of mobs) {
        const distance = (mob.x - x) * (slot === "forward" ? dir : 1);
        if (!mob.hp || targets.has(mob) || Math.abs(distance) > reach || (slot === "forward" && distance < 0)) continue;
        targets.add(mob);
        const side = Math.sign(mob.x - x) || dir;
        hitMob(mob, skill.damage, config.pull ? -side : side, config.pull ? 210 : 140, element);
      }
    }
    return combo.age < config.end;
  });
}

function update(dt, now) {
  const p = player;
  const push = Combat.tick(p, dt);
  if (p.hp === 0) {
    pressed.clear();
    p.death += dt;
    movePlayer(p, push, dt);
    return;
  }

  p.mana = Math.min(skill.maxMana, p.mana + skill.regen * dt);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.cast = Math.max(0, p.cast - dt);
  p.swordCharge = Math.max(0, p.swordCharge - dt);
  p.manaWarning = Math.max(0, p.manaWarning - dt);
  p.comboBanner = Math.max(0, (p.comboBanner ?? 0) - dt);
  const stunned = p.flash > 0.1;
  const axis = stunned ? 0 : Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  if (p.attack < 0 && p.cast === 0 && axis) p.dir = axis;
  updateK(p, now, stunned);
  const charging = p.chargeTime >= CHARGE_MIN;
  if (!stunned && !charging && pressed.has("KeyJ") && p.attack < 0 && p.cast === 0) {
    p.attack = 0;
    p.swing = 0;
    p.targets.clear();
  }
  if (!stunned && p.grounded && (pressed.has("KeyW") || pressed.has("Space"))) {
    p.vy = -JUMP;
    p.grounded = false;
  }
  pressed.clear();

  p.moving = axis !== 0;
  p.clock += dt;
  movePlayer(p, push + axis * SPEED * (charging || p.attack >= 0 ? 0.45 : 1) * dt, dt);
  for (const mob of mobs) moveMob(mob, dt);
  resolveCombat(p, dt);
  if (p.hp > 0) updateProgress(p, dt);
  if (p.attack >= 0) {
    p.attack += dt;
    if (p.attack >= ATTACK_FRAMES / ATTACK_FPS) p.attack = -1;
  }

  const target = clamp(p.x - WIDTH * 0.42, 0, WORLD - WIDTH);
  camera += (target - camera) * Math.min(1, dt * 8);
}

function hitTint(actor) {
  if (!actor.flash) return null;
  return Math.ceil(actor.flash * 18) % 2 ? "#fff4e7" : "#e04a40";
}

function drawSprite(name, frame, x, y, flip, tint) {
  const [w, h, ax, ay] = sprites[name];
  let image = art[name];
  let sx = frame * w;
  if (tint) {
    // Tint only the opaque pixels of this frame, without touching the scene behind it.
    flashCtx.clearRect(0, 0, w, h);
    flashCtx.drawImage(image, sx, 0, w, h, 0, 0, w, h);
    flashCtx.globalCompositeOperation = "source-atop";
    flashCtx.fillStyle = tint;
    flashCtx.fillRect(0, 0, w, h);
    flashCtx.globalCompositeOperation = "source-over";
    image = flashCanvas;
    sx = 0;
  }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, sx, 0, w, h, -ax, -ay, w, h);
  ctx.restore();
}

function drawTrees(scroll, factor, spacing, height, base, alpha) {
  const offset = Math.round(scroll * factor);
  ctx.globalAlpha = alpha;
  for (let i = Math.floor(offset / spacing) - 1; i * spacing - offset < WIDTH; i++) {
    const tall = height + ((i + 30) % 3) * 18;
    const wide = Math.round(tall * 96 / 208);
    const x = i * spacing - offset;
    ctx.drawImage(art.tree, 0, 720, 96, 208, x, base - tall, wide, tall);
  }
  ctx.globalAlpha = 1;
}

function drawBar(x, y, w, h, ratio, mana = false) {
  const filled = Math.round((w - 2) * ratio);
  ctx.fillStyle = "#75644a";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#2d2323";
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  if (filled > 0) {
    ctx.fillStyle = mana ? "#316caa" : "#b83f3d";
    ctx.fillRect(x + 1, y + 1, filled, h - 2);
    ctx.fillStyle = mana ? "#86ddff" : "#f28a68";
    ctx.fillRect(x + 1, y + 1, filled, 1);
  }
}

function drawHud() {
  ctx.fillStyle = "#15231ee8";
  ctx.fillRect(8, 8, 172, 79);
  ctx.fillRect(WIDTH - 146, 8, 138, 52);
  drawBar(13, 14, 80, 9, player.hp / player.maxHp);
  drawBar(13, 28, 80, 9, player.mana / skill.maxMana, true);
  ctx.fillStyle = "#f3edcb";
  ctx.font = "bold 11px monospace";
  ctx.fillText(`${player.hp}/${player.maxHp} HP`, 98, 22);
  ctx.fillText(`${Math.floor(player.mana)}/${skill.maxMana} MP`, 98, 36);
  const status = player.manaWarning > 0 ? "Thiếu mana" : player.chargeTime >= CHARGE_MIN ? "Đang gồng"
    : player.cooldown > 0 ? `${player.cooldown.toFixed(1)}s` : player.mana < skill.cost ? "Thiếu mana" : "Sẵn sàng";
  ctx.fillText(`K · ${elements[themeIndex].label} · ${status}`, 13, 52);
  ctx.fillText(`Wave ${run.wave}/${RPG.waves.length} · Còn ${run.remaining}`, 13, 66);
  ctx.fillText(`Đã hạ ${run.kills} quái`, 13, 80);
  ctx.drawImage(art.hud, 138, 154, 28, 28, WIDTH - 140, 12, 13, 13);
  ctx.fillText(`Điểm: ${run.score}`, WIDTH - 122, 22);
  ctx.fillText(`Best wave: ${best.bestWave}`, WIDTH - 140, 38);
  ctx.fillText(`Best score: ${best.bestScore}`, WIDTH - 140, 52);

  const banner = run.cleared ? "Đã vượt qua cả 3 wave! · R: Chơi lại"
    : run.nextWave > 0 ? `Qua wave ${run.wave}! Wave ${run.wave + 1} sắp đến…`
    : run.banner > 0 ? `Wave ${run.wave} bắt đầu!` : "";
  if (banner && player.hp > 0) {
    ctx.fillStyle = "#15231ee8";
    ctx.fillRect(108, 94, 264, 24);
    ctx.fillStyle = "#f3edcb";
    ctx.textAlign = "center";
    ctx.fillText(banner, WIDTH / 2, 109);
    ctx.textAlign = "left";
  }
  if (player.comboBanner > 0 && player.hp > 0) {
    ctx.fillStyle = "#15231ee8";
    ctx.fillRect(115, 245, 250, 18);
    ctx.fillStyle = "#ffe6a8";
    ctx.textAlign = "center";
    ctx.fillText(player.comboLabel, WIDTH / 2, 258);
    ctx.textAlign = "left";
  }
}

function drawDrop(drop, view) {
  const x = Math.round(drop.x - view);
  const y = drop.y;
  if (x < -8 || x > WIDTH + 8) return;
  if (drop.type === "potion") {
    ctx.fillStyle = "#302332";
    ctx.fillRect(x - 5, y - 10, 10, 9);
    ctx.fillRect(x - 3, y - 14, 6, 4);
    ctx.fillStyle = "#deb17b";
    ctx.fillRect(x - 2, y - 13, 4, 3);
    ctx.fillStyle = "#eb5361";
    ctx.fillRect(x - 4, y - 9, 8, 7);
    ctx.fillStyle = "#ffe0c8";
    ctx.fillRect(x - 2, y - 8, 2, 3);
  } else {
    ctx.fillStyle = "#765027";
    ctx.fillRect(x - 5, y - 11, 10, 10);
    ctx.fillStyle = "#e3a943";
    ctx.fillRect(x - 4, y - 10, 8, 8);
    ctx.fillStyle = "#ffeb93";
    ctx.fillRect(x - 1, y - 9, 2, 6);
  }
}

function render() {
  const shake = Math.round(3 * (chargeShake / CHARGE_SHAKE_TIME) * Math.cos((CHARGE_SHAKE_TIME - chargeShake) * 100));
  const scroll = camera + shake;
  const view = Math.round(scroll);
  const skyWidth = art.sky.naturalWidth;
  const skyOffset = (Math.round(scroll * 0.13) % skyWidth + skyWidth) % skyWidth;
  for (let x = -skyOffset; x < WIDTH; x += skyWidth) ctx.drawImage(art.sky, x, 0);
  pixelFx.draw(ctx, view, "weatherBack");

  drawTrees(scroll, 0.28, 40, 112, GROUND + 8, 0.36);
  drawTrees(scroll, 0.57, 98, 148, GROUND + 4, 0.78);

  ctx.fillStyle = "#282719";
  ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
  for (let x = -((view % 48 + 48) % 48); x < WIDTH; x += 48) {
    ctx.drawImage(art.ground, 16, 10, 48, 48, x, GROUND, 48, 48);
  }

  for (const drop of run.drops) drawDrop(drop, view);
  for (const mob of mobs) {
    if (mob.death >= 0.32 || mob.x < view - 48 || mob.x > view + WIDTH + 48) continue;
    const x = Math.round(mob.x - view);
    const name = mob.hp ? "boar" : "hit";
    const frame = mob.hp ? Math.floor(mob.clock * 9) % 6 : Math.min(3, Math.floor(mob.death / 0.08));
    drawSprite(name, frame, x, mob.y, mob.dir > 0, mob.hp ? FX.statusTint(mob.status) ?? hitTint(mob) : null);
    FX.drawStatus(ctx, mob.status, x, mob.y);
    if (mob.sealTime > 0) FX.drawSeal(ctx, x, mob.y, mob.sealTime);
    if (mob.hp > 0 && mob.hp < mob.maxHp) drawBar(x - 13, mob.y - 36, 26, 5, mob.hp / mob.maxHp);
  }
  const p = player;
  const name = !p.hp ? "dead" : p.attack >= 0 || p.cast > 0 ? "attack" : !p.grounded ? "jump" : p.moving ? "run" : "idle";
  const frame = {
    dead: Math.min(7, Math.floor(p.death * 14)),
    attack: p.cast > 0 ? Math.min(3, 1 + Math.floor((CAST_TIME - p.cast) * ATTACK_FPS))
      : Math.min(ATTACK_FRAMES - 1, Math.floor(p.attack * ATTACK_FPS)),
    jump: clamp(Math.floor((p.vy + JUMP) / (2 * JUMP) * 15), 0, 14),
    run: Math.floor(p.clock * 13) % 8,
    idle: Math.floor(p.clock * 5) % 4,
  }[name];
  if (p.hp && (p.swordCharge > 0 || p.chargeTime >= CHARGE_MIN && elements[themeIndex].id === "shock")) {
    const blades = swordBlades[name];
    const [hx, hy, tx, ty] = blades[frame] ?? blades[0];
    p.swordBlade.splice(0, 4, hx * p.dir, hy, tx * p.dir, ty);
  }
  drawSprite(name, frame, p.x - view, p.y, p.dir < 0, hitTint(p));
  pixelFx.draw(ctx, view, "weatherFront");
  pixelFx.draw(ctx, view);
  FX.draw(ctx, view);
  drawHud();
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được ảnh: ${path}`));
    image.src = path;
  });
}

async function start() {
  try {
    await Promise.all([fxReady, ...Object.entries(paths).map(async ([name, path]) => {
      art[name] = await loadImage(path);
    })]);
    reset();
    render();
    message.hidden = true;
    let last;
    function tick(now) {
      if (pressed.has("KeyR")) reset();
      if (pressed.delete("KeyV")) {
        weatherEnabled = !weatherEnabled;
        refreshWeather();
      }
      const elapsed = last === undefined ? 0 : (now - last) / 1000;
      const dt = Math.min(elapsed, 1 / 30);
      FX.update(dt);
      pixelFx.update(dt);
      chargeShake = Math.max(0, chargeShake - dt);
      if (dt > 0) update(dt, now);
      last = now;
      render();
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  } catch (error) {
    message.textContent = error.message;
  }
}

start();