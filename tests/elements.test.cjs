const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

function setup({ reducedMotion = true } = {}) {
  const sources = ["combat.js", "rpg.js", "fx.js", "combat-fx.js", "charged-k.js", "element-combos.js", "map-weather.js", "main.js"].map((file) => {
    const source = readFileSync(resolve(__dirname, "../src", file), "utf8");
    return file === "main.js"
      ? source.replace(/^import .*;$/gm, "").replace(/\bstart\(\);\s*$/, "") : source.replace(/^export /gm, "");
  });
  const drawing = { save() {}, restore() {}, fillRect() {} };
  const node = { hidden: true, width: 480, height: 270, getContext: () => drawing, addEventListener() {}, focus() {} };
  const fxCalls = [];
  const weatherCalls = [];
  const chargeCalls = [];
  const kFxCalls = [];
  const handlers = {};
  const context = vm.createContext({
    document: { querySelector: () => ({ ...node }), createElement: () => ({ ...node }) },
    window: {
      matchMedia: () => ({ matches: reducedMotion }),
      addEventListener(name, handler) { handlers[name] = handler; },
    },
    press: (code, timeStamp = 0, repeat = false) => handlers.keydown({ code, timeStamp, repeat, preventDefault() {} }),
    release: (code, timeStamp) => handlers.keyup({ code, timeStamp }),
    fxCalls,
    weatherCalls,
    chargeCalls,
    kFxCalls,
    createFxManager: () => ({
      reset() { fxCalls.length = kFxCalls.length = weatherCalls.length = 0; },
      setCharge(actor, id, progress) { chargeCalls.push({ actor, id, progress }); },
      playCharged(id, phase, x, y, options) {
        const call = { id, phase, x, y, options, stopped: false };
        kFxCalls.push(call);
        return () => { call.stopped = true; };
      },
      play(name, x, y, options) {
        const call = { name, x, y, options, stopped: false };
        (options?.screen ? weatherCalls : fxCalls).push(call);
        return () => { call.stopped = true; };
      },
    }),
  });
  vm.runInContext(sources.join("\n"), context);
  return (source) => vm.runInContext(source, context);
}

test("K stays just above the ground in either direction, even in midair", () => {
  const run = setup();
  run(`
    reset();
    player.y = GROUND - 60;
    player.dir = -1;
    const slash = RPG.cast(player, GROUND, elements[1]);
    const box = RPG.advanceSlash(slash, 1 / 30);
  `);
  assert.equal(run("box.bottom"), run("GROUND"));
  assert.equal(run("box.top"), run("GROUND - 17"));
  assert.equal(run("slash.x < player.x - 12"), true);
  assert.equal(run("slash.element.id"), "ice");
  assert.equal(run("RPG.cast(player, GROUND, elements[1])"), null);
});

for (const [key, id, travel, impact, finish] of [
  [1, "fire", "fire/fireball", "impacts/crit-hit", "explosions/small-explosion"],
  [2, "ice", "ice/ice-lance", "impacts/hit-spark", "explosions/plasma-explosion"],
  [3, "shock", "projectiles/laser-bolt", "impacts/bullet-impact", "lightning/thunderclap"],
  [4, "holy", "projectiles/bullet-tracer", "impacts/parry", "explosions/firework-burst"],
  [5, "shadow", "projectiles/plasma-shot", "impacts/blunt-hit", "explosions/implosion"],
]) {
  test(`K/${key} plays all three ${id} phases and keeps them after switching`, () => {
    const run = setup();
    run(`reset(); player.x = 200; player.dir = -1; mobs[0].x = 150;
      press('${key === 4 ? 'Numpad' : 'Digit'}${key}'); press('KeyK'); release('KeyK', 100); update(1 / 60, 100);`);
    assert.equal(run("run.slashes[0].element.id"), id);
    assert.equal(run("fxCalls[0].options.dir"), -1);
    assert.equal(run("fxCalls[0].options.follow === run.slashes[0]"), true);
    run(`press('Digit${key === 1 ? 2 : 1}'); updateSlashes(0.5);`);
    assert.equal(run("fxCalls.map(({ name }) => name).join(',')"), [travel, impact, finish].join(','));
    assert.equal(run("fxCalls[0].stopped"), true);
    assert.equal(run("fxCalls[1].x"), run("mobs[0].x"));
  });
}

test("Charged K starts at 350 ms, stays charged at max until release, then flies in facing direction", () => {
  const run = setup();
  run(`reset(); selectElement(0); player.dir = -1; player.y = GROUND - 35; press('KeyK', 1000);
    updateK(player, 1349, false);`);
  assert.equal(run("chargeCalls.at(-1).actor"), null);
  run("updateK(player, 1350, false);");
  assert.equal(run("chargeCalls.at(-1).actor === player"), true);
  run("updateK(player, 6000, false);");
  assert.equal(run("chargeCalls.at(-1).progress"), 1);
  assert.equal(run("fxCalls.length"), 0);
  run("release('KeyK', 6100); updateK(player, 6100, false); const shot = run.chargedShots[0];");
  assert.equal(run("chargeCalls.at(-1).actor"), null);
  assert.equal(run("fxCalls.length"), 0);
  assert.equal(run("shot.element.id"), "fire");
  assert.equal(run("shot.tier"), 2);
  assert.equal(run("kFxCalls.map(({ phase }) => phase).join(',')"), "chargeCast,chargeCast,flash");
  assert.equal(run("kFxCalls[0].x > kFxCalls[1].x && kFxCalls[1].options.follow === shot"), true);
  assert.equal(run("chargeShake"), 0.16);
  assert.equal(run("shot.dir"), -1);
  assert.equal(run("shot.x"), run("player.x - 26"));
  assert.equal(run("shot.y"), run("player.y - 12"));
  assert.equal(run("shot.vx"), -440);
  assert.equal(run("player.mana"), 30);
  run("player.dir = 1; updateChargedShots(0.05);");
  assert.equal(run("shot.x"), run("player.x - 48"));
  assert.equal(run("shot.y"), run("player.y - 12"));
  assert.equal(run("fxCalls.length"), 0);
});

test("Charged K sweeps to first living contact and applies the mana-limited charge there", () => {
  const run = setup();
  run(`reset(); startWave(3); selectElement(0); player.x = 120; player.mana = 52.5;
    const [far, near, dead] = mobs;
    far.x = 271; near.x = 172; dead.x = 155; dead.hp = 0; mobs[3].x = 800;
    castChargedK(player, CHARGE_MAX); const shot = run.chargedShots[0];`);
  assert.equal(run("shot.ratio"), 12.5 / 30);
  assert.ok(Math.abs(run("shot.vx") - 358.3333333333) < 1e-8);
  assert.equal(run("player.mana"), 0);
  assert.equal(run("near.hp"), 5);
  run("selectElement(1); updateChargedShots(1);");
  assert.equal(run("run.chargedShots.length"), 0);
  assert.equal(run("fxCalls.length"), 0);
  assert.equal(run("kFxCalls.map(({ phase }) => phase).join(',')"), "chargeCast,chargeImpact");
  assert.equal(run("kFxCalls[0].stopped"), true);
  assert.equal(run("kFxCalls.at(-1).id"), "fire");
  assert.equal(run("kFxCalls.at(-1).x"), run("near.x"));
  assert.equal(run("kFxCalls.at(-1).y"), run("near.y - near.height / 2"));
  assert.ok(Math.abs(run("near.hp") - 1.3166666667) < 1e-8);
  assert.ok(Math.abs(run("near.knockback") - 313) < 1e-8);
  assert.equal(run("near.status.element.id"), "fire");
  assert.equal(run("far.hp"), 5);
});

test("Charged K explodes exactly at max range on a miss, at the original flight height", () => {
  const run = setup();
  run(`reset(); player.x = 400; player.y = GROUND - 100;
    press('KeyK'); release('KeyK', 350); updateK(player, 350, false);
    const shot = run.chargedShots[0]; mobs[0].x = 490;
    updateChargedShots(0.5);`);
  assert.equal(run("shot.vx"), 300);
  assert.equal(run("shot.scale"), 2.15);
  assert.equal(run("shot.x"), 576);
  assert.equal(run("fxCalls.length"), 0);
  run("updateChargedShots(0.5);");
  assert.equal(run("run.chargedShots.length"), 0);
  assert.equal(run("fxCalls.length"), 0);
  assert.equal(run("kFxCalls.at(-1).phase"), "chargeImpact");
  assert.equal(run("kFxCalls.at(-1).x"), run("426 + skill.range"));
  assert.equal(run("kFxCalls.at(-1).y"), run("GROUND - 112"));
  assert.equal(run("mobs[0].hp"), run("mobs[0].maxHp"));
});

test("K/5 tap preserves its original mapping, ground path, mana and force", () => {
  const run = setup();
  run(`reset(); press('Digit5'); player.x = 200; mobs[0].x = 235;
    castTapK(player); const slash = run.slashes[0]; updateSlashes(0.1);`);
  assert.equal(run("player.mana"), 65);
  assert.equal(run("slash.origin"), 212);
  assert.equal(run("slash.y"), run("GROUND - 9"));
  assert.equal(run("mobs[0].knockback"), 120);
  assert.equal(run("fxCalls[0].options.scale"), 2);
  assert.equal(run("fxCalls[0].options.size"), 5);
  assert.equal(run("fxCalls[0].options.palette.join(',')"), "#1b0a27,#4e2567,#9c5cb4,#edb6fa");
  assert.equal(run("fxCalls[1].options.palette.join(',')"), "#1b0a27,#593572,#b67cce,#f7dbff");
  assert.equal(run("fxCalls[2].options.light"), 0.55);
  assert.equal(run("kFxCalls.length"), 0);
});

test("minimum Charged K projectiles exceed Tap K at ratio zero, and low mana never falls back to tap", () => {
  const run = setup();
  run(`reset(); player.mana = skill.cost; castChargedK(player, CHARGE_MIN);`);
  assert.equal(run("player.manaWarning"), 1);
  assert.equal(run("player.mana"), 35);
  assert.equal(run("run.slashes.length + run.chargedShots.length"), 0);
  for (const key of [1, 2, 4, 5]) {
    assert.equal(run(`(() => {
      reset(); startWave(3); press('Digit${key}'); player.x = 200; mobs[0].x = 235;
      const element = elements[themeIndex];
      player.mana = skill.cost + CHARGE_MIN_SURCHARGE;
      castChargedK(player, CHARGE_MIN);
      const shot = run.chargedShots[0];
      updateChargedShots(0.1);
      return player.mana === 0 && run.slashes.length === 0 && shot.ratio === 0 &&
        shot.halfWidth > 8 && shot.halfHeight > 8 && shot.blastScale > 1 && shot.scale > 2 &&
        (element.id === 'shadow' ? run.vortices[0]?.shot === shot : mobs[0].knockback > (element.force ?? 120));
    })()`), true, `element key ${key}`);
  }
});

test("Charged K lightning attaches to the sword and doubles J damage for five seconds", () => {
  const run = setup();
  run(`reset(); startWave(3); press('Digit3'); player.mana = 40;
    const [first, second, expired] = mobs;
    for (const mob of mobs) { mob.x = 800; mob.speed = 0; }
    press('KeyK', 100); updateK(player, 450, false); release('KeyK', 450); updateK(player, 450, false);
    function swingAt(mob, now) {
      mob.x = player.x + 38;
      press('KeyJ', now);
      for (let i = 0; i < 30; i++) update(1 / 64, now + i * 1000 / 64);
      release('KeyJ', now + 500);
      mob.x = 800;
    }
    function advanceFrames(count, now) {
      for (let i = 0; i < count; i++) update(1 / 64, now + i * 1000 / 64);
    }`);
  assert.equal(run("player.mana"), 0);
  assert.equal(run("run.slashes.length + run.chargedShots.length"), 0);
  assert.equal(run("player.swordCharge"), 5);
  assert.equal(run("kFxCalls.map(({ id, phase }) => id + '/' + phase).join(',')"), "shock/sword");
  assert.equal(run("kFxCalls[0].options.follow === player && kFxCalls[0].options.lifetime === 5"), true);
  run("press('Digit1'); advanceFrames(16, 450); swingAt(first, 700); advanceFrames(266, 1168.75);");
  assert.equal(run("first.maxHp - first.hp"), 2);
  assert.equal(run("player.swordCharge"), 0.125);
  run("swingAt(second, 5325);");
  assert.equal(run("second.maxHp - second.hp"), 2);
  assert.equal(run("player.swordCharge"), 0);
  run("swingAt(expired, 5825);");
  assert.equal(run("expired.maxHp - expired.hp"), 1);
});

test("Charged K black hole pulls toward its FX center and damages exactly three times", () => {
  const run = setup();
  run(`reset(); startWave(3); press('Digit5'); player.x = 200;
    const [first, otherSide, outside, dead] = mobs;
    first.x = 278; otherSide.x = 196; outside.x = 400; dead.x = 250; dead.hp = 0;
    castChargedK(player, CHARGE_MIN); updateChargedShots(0.25);
    const vortex = run.vortices[0]; const impact = kFxCalls.at(-1);
    const advance = (frames) => {
      for (let i = 0; i < frames; i++) {
        for (const mob of mobs) moveMob(mob, 1 / 100);
        updateVortices(1 / 100);
      }
    };
    outside.speed = 0;`);
  assert.equal(run("run.chargedShots.length"), 0);
  assert.equal(run("impact.phase"), "chargeImpact");
  assert.equal(run("impact.x"), run("vortex.x"));
  assert.equal(run("impact.y"), run("vortex.shot.y"));
  run("advance(10);");
  assert.equal(run("first.x < 278 && otherSide.x > 196 && first.x > vortex.x && otherSide.x < vortex.x"), true);
  assert.equal(run("first.hp"), 5);
  for (const pulse of [1, 2, 3]) {
    run(`advance(${pulse === 1 ? 30 : 40});`);
    assert.equal(run("vortex.pulse"), pulse);
    for (const target of ["first", "otherSide"]) {
      assert.ok(Math.abs(run(`${target}.hp`) - (5 - pulse * 2.6 / 3)) < 1e-8, target);
      assert.equal(run(`${target}.x`), run("impact.x"));
    }
  }
  run("advance(21);");
  assert.equal(run("vortex.pulse"), 3);
  assert.equal(run("outside.hp === outside.maxHp && outside.x === 400 && dead.x === 250"), true);
  assert.equal(run("run.vortices.length"), 0);
  assert.equal(run("impact.stopped"), true);
  for (const dir of [-1, 1]) {
    run(`reset(); player.dir = ${dir}; player.x = player.dir < 0 ? 100 : WORLD - 100;
      castChargedK(player, CHARGE_MIN); updateChargedShots(1);`);
    const edge = run("run.vortices[0]");
    assert.equal(edge.x, run("player.dir < 0 ? 16 : WORLD - 16"));
    assert.equal(edge.x, (edge.area.left + edge.area.right) / 2);
    assert.equal(edge.x, run("kFxCalls.at(-1).x"));
  }
});

test("K+X Hex sigil prevents contact damage only for targets in range and only for three seconds", () => {
  const run = setup();
  run(`reset(); startWave(3); press('Digit5'); player.x = 200;
    const [sealed, outside] = mobs;
    sealed.x = 245; outside.x = 300;
    press('KeyK'); press('KeyX'); release('KeyK', 100); updateK(player, 100, false);
    updateCombos(0.57);`);
  assert.equal(run("fxCalls[0].name"), "shadow/hex-sigil");
  assert.equal(run("sealed.sealTime"), 0);
  run("updateCombos(0.02);");
  assert.equal(run("sealed.sealTime"), 3);
  assert.equal(run("outside.sealTime"), 0);
  assert.equal(run("sealed.maxHp - sealed.hp"), 2);
  run("outside.x = player.x; resolveCombat(player, 0);");
  assert.equal(run("player.hp"), 4);
  run(`outside.x = 800; player.invulnerable = 0;
    moveMob(sealed, 2.875); sealed.x = player.x; resolveCombat(player, 0);`);
  assert.equal(run("sealed.sealTime"), 0.125);
  assert.equal(run("player.hp"), 4);
  run("moveMob(sealed, 0.125); sealed.x = player.x; resolveCombat(player, 0);");
  assert.equal(run("sealed.sealTime"), 0);
  assert.equal(run("player.hp"), 3);
});

test("Charged K adds an echo at 0.5 and adds the opening flash only at 0.9", () => {
  const run = setup();
  for (const [mana, tier, phases] of [
    [54.9, 0, "chargeCast"], [55, 1, "chargeCast,chargeCast"],
    [66.9, 1, "chargeCast,chargeCast"], [67, 2, "chargeCast,chargeCast,flash"],
  ]) {
    run(`reset(); player.mana = ${mana}; castChargedK(player, CHARGE_MAX);`);
    assert.equal(run("run.chargedShots[0].tier"), tier);
    assert.equal(run("kFxCalls.map(({ phase }) => phase).join(',')"), phases);
    assert.equal(run("chargeShake > 0"), tier === 2);
  }
});

test("J plays one sword animation per strike and a spark only for a successful hit", () => {
  const run = setup();
  run(`reset(); press('Digit4'); mobs[0].x = player.x + 38; press('KeyJ');
    for (let i = 0; i < 28; i++) update(1 / 60);`);
  assert.equal(run("fxCalls.map(({ name }) => name).join(',')"),
    "melee/sword-slash,impacts/hit-spark,melee/sword-slash");
  assert.equal(run("mobs[0].hp"), 2);
});

test("fire kills once through invulnerability and awards the normal reward", () => {
  const run = setup();
  run(`
    reset();
    const mob = mobs[0];
    hitMob(mob, skill.damage, 1, 120, elements[0]);
    moveMob(mob, 0.5);
  `);
  assert.equal(run("mob.hp"), 1);
  run("mob.invulnerable = 1; moveMob(mob, 0.25); moveMob(mob, 0.5);");
  assert.equal(run("mob.hp"), 0);
  assert.equal(run("run.kills"), 1);
  assert.equal(run("run.remaining"), 1);
  assert.equal(run("run.score"), 100);
});

test("K keeps the element it was cast with and hits each boar only once", () => {
  const run = setup();
  run(`
    reset();
    startWave(3);
    const [first, second, missed] = mobs;
    first.x = 126; second.x = 150; missed.x = 320;
    run.slashes.push(RPG.cast(player, GROUND, elements[1]));
    selectElement(0);
    for (let i = 0; i < 25; i++) updateSlashes(1 / 60);
  `);
  assert.equal(run("first.hp === 3 && second.hp === 3 && missed.hp === 5"), true);
  assert.equal(run("first.status.element.id === 'ice' && second.status.element.id === 'ice' && missed.status === null"), true);
});

test("a piercing miss plays only its finish at max range and deals no damage", () => {
  const run = setup();
  run(`
    reset();
    run.slashes.push(RPG.cast(player, GROUND, elements[1]));
    updateSlashes(1 / 60);
  `);
  assert.equal(run("fxCalls.length"), 0);
  run("updateSlashes(1);");
  assert.equal(run("run.slashes.length"), 0);
  assert.equal(run("fxCalls.length"), 1);
  assert.equal(run("fxCalls[0].name"), "explosions/plasma-explosion");
  assert.equal(run("mobs.every((mob) => mob.hp === mob.maxHp)"), true);
});

test("AoE detonates on the first living boar in travel order and only damages the blast area", () => {
  const run = setup();
  run(`
    reset();
    startWave(3);
    const [far, nearby, first, dead] = mobs;
    far.x = 230; nearby.x = 174; first.x = 127; dead.x = 105; dead.hp = 0;
    run.slashes.push(RPG.cast(player, GROUND, elements[0]));
    updateSlashes(0.25);
  `);
  assert.equal(run("run.slashes.length"), 0);
  assert.equal(run("first.hp === 3 && nearby.hp === 3 && far.hp === 5"), true);
  assert.equal(run("first.status.element.id === 'fire' && nearby.status.element.id === 'fire'"), true);
  assert.equal(run("fxCalls.map(({ name }) => name).join(',')"),
    "impacts/crit-hit,impacts/crit-hit,explosions/small-explosion");
  assert.equal(run("fxCalls[2].x"), run("first.x"));
});

test("an AoE miss detonates at max range and can reach boars outside slash reach", () => {
  const run = setup();
  run(`
    reset();
    startWave(3);
    const [splash, outside] = mobs;
    const slash = RPG.cast(player, GROUND, elements[3]);
    const end = slash.x + skill.range;
    splash.x = end + 45; outside.x = end + 75;
    run.slashes.push(slash);
    updateSlashes(0.25);
  `);
  assert.equal(run("fxCalls.length"), 0);
  assert.equal(run("splash.hp"), 5);
  run("updateSlashes(0.25);");
  assert.equal(run("slash.x"), run("end"));
  assert.equal(run("run.slashes.length"), 0);
  assert.equal(run("splash.status.element.id"), "shadow");
  assert.equal(run("splash.hp === 3 && outside.hp === 5"), true);
  assert.equal(run("fxCalls.length"), 2);
  assert.equal(run("fxCalls[0].x"), run("splash.x"));
  assert.equal(run("fxCalls[1].x"), run("end"));
});

test("ice prevents movement and contact; shock pushes; shadow slows", () => {
  const run = setup();
  run(`
    reset();
    const [ice, shock] = mobs;
    player.x = ice.x;
    const startX = ice.x;
    hitMob(ice, 2, 1, 120, elements[1]);
    moveMob(ice, 0.5);
    resolveCombat(player, 0.01);
    const shockX = shock.x;
    hitMob(shock, 2, 1, 120, elements[2]);
    moveMob(shock, 0.05);
  `);
  assert.equal(run("ice.x"), run("startX"));
  assert.equal(run("player.hp"), 5);
  assert.equal(run("shock.x - shockX"), 15);
  assert.equal(run("shock.clock"), 0);
  run("moveMob(ice, 0.71); moveMob(shock, 0.51);");
  assert.equal(run("ice.status === null && shock.status === null"), true);
  run(`
    reset();
    const slowed = mobs[0];
    hitMob(slowed, 2, 1, 0, elements[3]);
    for (let i = 0; i < 60; i++) moveMob(slowed, 1 / 60);
  `);
  assert.ok(run("slowed.clock") > 0.25 && run("slowed.clock") < 0.4);
});

test("holy bonus is only consumed by a successful melee hit", () => {
  const run = setup();
  run(`
    reset();
    startWave(3);
    const mob = mobs[0];
    hitMob(mob, 2, 1, 120, elements[4]);
    const blocked = hitMob(mob, 1, 1, 170);
  `);
  assert.equal(run("blocked"), false);
  assert.equal(run("mob.status.element.id"), "holy");
  run("moveMob(mob, 0.25); hitMob(mob, 1, 1, 170);");
  assert.equal(run("mob.hp"), 1);
  assert.equal(run("mob.status"), null);
});

test("all status visuals draw with an active tint and never outlive their timer", () => {
  const run = setup();
  assert.equal(run(`elements.every((element) => {
    const mob = Combat.fighter(5, 32, 24);
    RPG.applyStatus(mob, element);
    FX.drawStatus(ctx, mob.status, 20, GROUND);
    const tinted = Boolean(FX.statusTint(mob.status));
    RPG.tickStatus(mob, element.duration);
    return tinted && mob.status === null;
  })`), true);
});

const comboLabels = [
  ["Hỏa Long Tức", "Vòng Hỏa Ngục", "Hỏa Trụ"],
  ["Băng Thứ Liên Hoàn", "Băng Hoa Bùng Nổ", "Thiên Băng"],
  ["Sét Dây Chuyền", "Lôi Chấn", "Thiên Lôi Tam Kích"],
  ["Nhật Luân", "Thánh Vực Hồi Phục", "Phán Quyết Thiên Quang"],
  ["Đoạt Hồn", "Phong Ấn Hắc Ám", "Vực Sâu Hắc Ám"],
];

for (const [index, labels] of comboLabels.entries()) {
  for (const [slot, [key, cost]] of [["Z", 26], ["X", 34], ["C", 44]].entries()) {
    const label = labels[slot];
    test(`K+${key} casts ${label}, costs ${cost} MP and does not also release K`, () => {
      const run = setup();
      run(`reset(); startWave(3); player.x = 200; mobs[0].x = 245;
        press('Digit${index + 1}'); press('KeyK', 100); updateK(player, 500, false);`);
      assert.equal(run("chargeCalls.at(-1).actor === player"), true);
      assert.ok(run("comboHint.textContent").includes(`K + ${key}: ${label} (${cost} MP)`));
      run(`press('Key${key}', 501); press('Digit${index === 0 ? 2 : 1}');
        release('Key${key}', 502); release('KeyK', 503); updateK(player, 503, false);`);
      assert.equal(run("run.combos.length"), 1);
      assert.equal(run("player.comboLabel"), label);
      assert.equal(run("player.mana"), 100 - cost);
      assert.equal(run("player.cooldown"), key === "C" ? 2.45 : 1.8);
      assert.equal(run("run.slashes.length + run.chargedShots.length"), 0);
      assert.equal(run("chargeCalls.at(-1).actor"), null);
      run("for (let i = 0; i < 80; i++) updateCombos(0.05);");
      assert.ok(run("mobs[0].hp < mobs[0].maxHp"));
      assert.equal(run("run.combos.length"), 0);
    });
  }
}

test("combo rejects insufficient mana, cooldown, and repeated keys without a fallback cast", () => {
  const run = setup();
  run(`reset(); player.mana = 43;
    press('KeyC'); updateK(player, 0, false); release('KeyC', 1);
    press('KeyK', 2); press('KeyC', 3, true); updateK(player, 3, false);`);
  assert.equal(run("run.combos.length + run.slashes.length"), 0);
  run(`press('KeyC', 4); release('KeyK', 5); updateK(player, 5, false);`);
  assert.equal(run("player.mana"), 43);
  assert.equal(run("player.manaWarning"), 1);
  run(`player.mana = 100; player.cooldown = 0.1; release('KeyC', 6);
    press('KeyK', 7); press('KeyC', 8); release('KeyK', 9); updateK(player, 9, false);`);
  assert.equal(run("player.mana"), 100);
  assert.equal(run("run.combos.length + run.slashes.length + run.chargedShots.length"), 0);
});

test("chain selects living boars in reach and its FX keeps tracking after each hit", () => {
  const run = setup();
  run(`reset(); startWave(3); player.x = 300; player.dir = -1;
    const [far, first, dead, second] = mobs;
    first.x = 258; second.x = 195; far.x = 88; dead.x = 285; dead.hp = 0;
    press('Digit3'); press('KeyK'); press('KeyZ'); release('KeyK', 100);
    updateK(player, 100, false);
    const effect = fxCalls[0]; const combo = run.combos[0];`);
  assert.equal(run("effect.name"), "lightning/chain-lightning");
  assert.equal(run("combo.route.length === 2 && combo.route[0] === first && combo.route[1] === second"), true);
  run("updateCombos(0.18); first.x -= 17; updateCombos(0.06);");
  assert.equal(run("first.hp === 3 && second.hp === 5"), true);
  assert.equal(run("effect.options.targets[0][0]"), 59);
  run("updateCombos(0.02); second.x -= 12; second.y -= 6; updateCombos(0.03);");
  assert.equal(run("first.hp === 3 && second.hp === 3 && far.hp === 5"), true);
  assert.equal(run("effect.options.targets[1].join(',')"), "117,-18");
});

test("wave weather replaces both layers, can be disabled, and respects reduced motion", () => {
  const run = setup({ reducedMotion: false });
  run("reset();");
  const expected = [["fog", "fireflies"], ["storm", "rain"], ["aurora", "snow"]];
  for (const [index, pair] of expected.entries()) {
    if (index) run(`startWave(${index + 1});`);
    assert.equal(run("weatherCalls.slice(-2).map(({ name }) => name).join(',')"), pair.map((name) => `weather/${name}`).join(","));
    assert.equal(run("weatherCalls.slice(0, -2).every(({ stopped }) => stopped)"), true);
    assert.equal(run("weatherCalls.slice(-2).every(({ x, options, stopped }) => !stopped && x === 240 && options.screen && options.lifetime === Infinity)"), true);
  }
  run("weatherEnabled = false; refreshWeather(); startWave(1);");
  assert.equal(run("weatherCalls.length"), 6);
  assert.equal(run("weatherCalls.every(({ stopped }) => stopped)"), true);
  assert.equal(run("weatherHint.textContent"), "Đang tắt");
  const reduced = setup();
  reduced("reset();");
  assert.equal(reduced("weatherCalls.length"), 0);
});