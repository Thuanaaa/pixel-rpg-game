import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createFxManager, fxReady } from "../src/fx-manager.js";
import { meleeFx, skillFx } from "../src/combat-fx.js";
import { chargedKProfile, createKFx } from "../src/k-fx.js";
import { chargedFx, chargedKProfile as chargeProfile, shadowVortex } from "../src/charged-k.js";

test("real PixelFX animates at 2x, tracks the projectile, and keeps the full explosion lifetime", async (t) => {
  await fxReady;
  t.mock.method(console, "warn", () => {});
  globalThis.document = {
    createElement() {
      const buffer = {};
      buffer.getContext = () => ({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData({ data }) { buffer.pixels = data; },
      });
      return buffer;
    },
  };
  t.after(() => { delete globalThis.document; });

  const fx = createFxManager(480, 270);
  const draws = [];
  const ctx = {
    save() {}, restore() {},
    drawImage(buffer, x, y, w, h) {
      assert.equal(this.imageSmoothingEnabled, false);
      const scale = w / buffer.width;
      assert.equal(h, buffer.height * scale);
      let left = Infinity, top = Infinity;
      for (let i = 0; i < buffer.pixels.length / 4; i++) {
        if (!buffer.pixels[i * 4 + 3]) continue;
        left = Math.min(left, i % buffer.width);
        top = Math.min(top, Math.floor(i / buffer.width));
      }
      draws.push({ scale, left: x + left * scale, top: y + top * scale,
        hash: createHash("sha256").update(buffer.pixels).digest("hex") });
    },
  };
  assert.throws(() => fx.play("projectiles/missing", 0, 0), /projectiles\/missing\.js/);

  const follow = { x: 302, y: 208 };
  const stop = fx.play("fire/fireball", follow.x, 205, { scale: 2, follow });
  assert.equal(typeof stop, "function");
  fx.draw(ctx, 1);
  fx.update(0.1);
  fx.draw(ctx, 1);
  assert.notEqual(draws[0].hash, draws[1].hash);
  follow.x += 2;
  follow.y -= 4;
  fx.draw(ctx, 1);
  assert.ok(Number.isFinite(draws[1].left));
  assert.equal(draws[1].scale, 2);
  assert.equal(draws[2].left, draws[1].left + 2);
  assert.equal(draws[2].top, draws[1].top - 4);
  stop();
  fx.draw(ctx, 1);
  assert.equal(draws.length, 3);

  assert.equal(typeof fx.play("explosions/small-explosion", 120, 224, { scale: 3, size: 0.19 }), "function");
  fx.draw(ctx, 1);
  fx.update(0.5);
  fx.draw(ctx, 1);
  assert.notEqual(draws[3].hash, draws[4].hash);
  fx.update(4.8);
  fx.draw(ctx, 1);
  assert.equal(draws.length, 6);
  fx.update(0.11);
  fx.draw(ctx, 1);
  assert.equal(draws.length, 6);

  for (const phases of [meleeFx, ...Object.values(skillFx)]) {
    for (const { name, lift = 0, ...style } of Object.values(phases)) {
      const end = fx.play(name, 240, 200 - lift, { ...style, dir: -1 });
      assert.equal(typeof end, "function", name);
      fx.update(0.15);
      fx.draw(ctx, 0);
      assert.ok(Number.isFinite(draws.at(-1).left), `${name} renders visible pixels`);
      end();
    }
  }
  assert.equal(console.warn.mock.calls.length, 0);
});

test("each charged element has distinct cast, flight and impact, with bounded tier detail", () => {
  let ops = [], alpha = 1;
  const stack = [];
  const ctx = new Proxy({}, {
    get(target, name) {
      if (name === "globalAlpha") return alpha;
      if (name === "save") return () => stack.push(alpha);
      if (name === "restore") return () => { alpha = stack.pop(); };
      return (...args) => {
        assert.ok(args.every(Number.isFinite), name);
        ops.push([name, ...args]);
      };
    },
    set(target, name, value) {
      if (name === "globalAlpha") alpha = value;
      ops.push([name, value]);
      return true;
    },
  });
  const signatures = [new Set(), new Set(), new Set()];
  for (const id of ["fire", "ice", "shock", "shadow", "holy"]) {
    const counts = [];
    for (const ratio of [0, 0.5, 0.85, 1]) {
      const fx = createKFx(480);
      const shot = { ...chargedKProfile(ratio), x: 120, y: 212, origin: 200, dir: -1, age: 0.12, element: { id } };
      assert.equal(shot.tier, ratio < 0.5 ? 0 : ratio < 0.85 ? 1 : 2);
      fx.chargedCast(shot);
      fx.draw(ctx, 0, [], 224);
      if (ratio === 0) signatures[0].add(JSON.stringify(ops));
      assert.ok(ops.some((op) => op.join() === "scale,-1,1"));
      fx.reset();
      ops = [];
      fx.draw(ctx, 0, [shot], 224);
      if (ratio === 0) signatures[1].add(JSON.stringify(ops));
      counts.push(ops.length);
      ops = [];
      fx.chargedImpact(shot, 104, 212);
      fx.update(0.1);
      fx.draw(ctx, 0, [], 224);
      if (ratio === 0) signatures[2].add(JSON.stringify(ops));
      assert.ok(ops.length > 10 && ops.length < 550);
      fx.update(1);
      ops = [];
      fx.draw(ctx, 0, [], 224);
      assert.equal(ops.length, 0);
      assert.equal(stack.length, 0);
      assert.equal(alpha, 1);
    }
    assert.ok(counts[0] < counts[1] && counts[1] < counts[2] && counts[2] <= counts[3] && counts[3] < 400, id);
  }
  assert.deepEqual(signatures.map((set) => set.size), [5, 5, 5]);
});

test("live Charged K auras and projectile phases draw distinct pixels and follow their anchors", async (t) => {
  await fxReady;
  t.mock.method(console, "warn", () => {});
  globalThis.document = { createElement() {
    const buffer = {};
    buffer.getContext = () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData({ data }) { buffer.pixels = data; },
    });
    return buffer;
  } };
  t.after(() => { delete globalThis.document; });

  const fx = createFxManager(480, 270);
  const actor = { x: 242.2, y: 198.6, height: 42, swordBlade: [4, -17, 22, -9] };
  const shot = { x: 242.2, y: 160.8 };
  const passes = [];
  const ctx = {
    save() {}, restore() {},
    drawImage(buffer, x, y, w, h) {
      assert.equal(this.imageSmoothingEnabled, false);
      assert.ok([x, y, w, h].every(Number.isInteger));
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (let i = 0; i < buffer.pixels.length / 4; i++) {
        if (buffer.pixels[i * 4 + 3] * this.globalAlpha < 95) continue;
        const px = x + (i % buffer.width) * w / buffer.width;
        const py = y + Math.floor(i / buffer.width) * h / buffer.height;
        left = Math.min(left, px); right = Math.max(right, px);
        top = Math.min(top, py); bottom = Math.max(bottom, py);
      }
      passes.push({ left, right, top, bottom, hash: createHash("sha256").update(buffer.pixels).digest("hex") });
    },
  };
  function render() {
    passes.length = 0;
    fx.draw(ctx, 0.3);
    return passes.slice();
  }
  const signature = (frame) => frame.map(({ hash }) => hash).join(",");
  const bounds = (frame) => ({ left: Math.min(...frame.map(({ left }) => left)), right: Math.max(...frame.map(({ right }) => right)),
    top: Math.min(...frame.map(({ top }) => top)), bottom: Math.max(...frame.map(({ bottom }) => bottom)) });
  const signatures = [new Set(), new Set(), new Set()];
  for (const id of Object.keys(chargedFx)) {
    fx.setCharge(actor, id, 0);
    const auraStart = render();
    fx.setCharge(actor, id, 1);
    fx.update(3);
    const aura = render();
    assert.notEqual(signature(auraStart), signature(aura), id);
    if (id === "shock") {
      assert.ok(bounds(aura).left >= actor.x && bounds(aura).right >= actor.x + 20, "shock aura follows the blade");
    } else {
      assert.ok(bounds(aura).left < actor.x && bounds(aura).right > actor.x, `${id} aura surrounds actor`);
    }
    signatures[0].add(signature(aura));
    fx.setCharge(null);
    assert.equal(render().length, 0);

    if (id === "shock") {
      fx.playCharged(id, "sword", actor.x, actor.y, { follow: actor, lifetime: 5 });
      const right = bounds(render());
      assert.ok(right.left >= actor.x && right.right >= actor.x + 20);
      actor.swordBlade.splice(0, 4, -4, -17, -22, -9);
      const left = bounds(render());
      assert.ok(left.right <= actor.x && left.left <= actor.x - 20);
      fx.update(4.5);
      assert.ok(Number.isFinite(bounds(render()).left));
      fx.update(0.5);
      assert.equal(render().length, 0);
      continue;
    }

    const { scale } = chargeProfile(0);
    const flight = (dir) => fx.playCharged(id, "chargeCast", shot.x, shot.y, { dir, scale, follow: shot, lifetime: 0.5 });
    let stop = flight(1);
    const frame = render();
    signatures[1].add(signature(frame));
    let cast = bounds(frame);
    const { name, ...style } = skillFx[id].travel;
    const stopTap = fx.play(name, shot.x, shot.y, style);
    const tap = bounds(render().slice(frame.length));
    stopTap();
    if (id === "fire") {
      const width = cast.right - cast.left, height = cast.bottom - cast.top;
      assert.equal(chargedFx.fire.chargeCast[0].name, "fire/fire-tornado");
      assert.ok(width > 0 && cast.left < shot.x && cast.right > shot.x, "tornado spans its flight anchor");
      assert.ok(height > width * 0.75 && cast.top < shot.y - 30, "tornado forms an upright funnel");
    } else {
      assert.ok(cast.right - cast.left > tap.right - tap.left, `${id} charge is longer than tap`);
    }
    assert.ok(cast.bottom - cast.top > tap.bottom - tap.top, `${id} charge is thicker than tap`);
    shot.x += 12; shot.y -= 8;
    const moved = bounds(render());
    assert.ok(Math.abs(moved.left - cast.left - 12) <= 2, `${id} follows x`);
    assert.ok(Math.abs(moved.top - cast.top + 8) <= 2, `${id} follows y`);
    shot.x -= 12; shot.y += 8;
    stop();
    stop = flight(-1);
    const mirrored = render();
    if (id !== "fire") assert.notEqual(signature(frame), signature(mirrored), `${id} facing changes flight`);
    cast = bounds(mirrored);
    assert.ok(cast.right > shot.x && Number.isFinite(cast.left), `${id} mirrored flight has pixels`);
    stop();
    assert.equal(render().length, 0);

    fx.playCharged(id, "chargeImpact", shot.x, shot.y, { scale });
    fx.update(0.08);
    const impact = render();
    assert.ok(Number.isFinite(bounds(impact).left), `${id} impact has visible pixels`);
    signatures[2].add(signature(impact));
    if (id === "ice" || id === "shadow") {
      fx.update(0.93);
      assert.ok(Number.isFinite(bounds(render()).left), `${id} impact is still visible after one second`);
      fx.update(id === "ice" ? 0.15 : shadowVortex.duration - 1);
    } else {
      fx.update(1);
    }
    assert.equal(render().length, 0);
  }
  assert.deepEqual(signatures.map((set) => set.size), [5, 4, 4]);
  fx.playCharged("fire", "flash", shot.x, shot.y);
  assert.ok(Number.isFinite(bounds(render()).left), "opening flash has visible pixels");
  fx.update(0.12);
  assert.equal(render().length, 0);
  assert.equal(fx.playCharged("missing", "chargeCast", 0, 0), null);
  const missing = { name: "shadow/missing-charge" };
  chargedFx.shadow.testMissing = [missing];
  t.after(() => { delete chargedFx.shadow.testMissing; });
  assert.equal(fx.playCharged("shadow", "testMissing", 0, 0), null);
  assert.equal(render().length, 0);
  assert.equal(console.warn.mock.calls.length, 2);
  assert.match(console.warn.mock.calls[0].arguments[0], /missing\/chargeCast/);
  assert.match(console.warn.mock.calls[1].arguments[0], /shadow\/missing-charge/);
});