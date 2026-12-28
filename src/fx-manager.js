import { clearFrame, composite, createFrame, createFx } from "../core/index.js";
import { meleeFx, skillFx } from "./combat-fx.js";
import { chargedFx, chargeFlash } from "./charged-k.js";
import { elementCombos } from "./element-combos.js";
import { mapWeather } from "./map-weather.js";

const effects = new Map();
const requiredNames = new Set([
  "pickups/collect-burst", "pickups/heart-pickup",
  ...[meleeFx, ...Object.values(skillFx)]
    .flatMap((phases) => Object.values(phases).map(({ name }) => name)),
  ...Object.values(elementCombos).flatMap((combos) => Object.values(combos).flatMap(({ fx }) => fx.map(({ name }) => name))),
  ...mapWeather.flatMap(({ fx }) => fx.map(({ name }) => name)),
]);
const chargedNames = Object.values(chargedFx).flatMap((phases) => Object.values(phases).flat().map(({ name }) => name));
const names = new Set([...requiredNames, ...chargedNames, chargeFlash]);
const warned = new Set();

function warnCharge(key, error) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[Charged K] Thiếu hoặc lỗi FX: ${key}`, error);
}

const assetPath = (name) => new URL(`../fx/${name}.js`, import.meta.url).href;

function fxError(path, action, cause) {
  return new Error(`[PixelFX] ${action} ${path}: ${cause?.message ?? cause}`, { cause });
}

export const fxReady = Promise.allSettled([...names].map(async (name) => {
  const path = assetPath(name);
  try {
    const mod = await import(path);
    let effect = mod;
    if (typeof mod.create === "function") {
      effect = { ...mod, create(options) {
        const impl = mod.create(options);
        if (typeof impl?.draw !== "function") throw new TypeError("create() không trả về draw()");
        return impl;
      } };
      createFx(effect);
    } else if (mod.create !== undefined || typeof mod.draw !== "function") {
      throw new TypeError("Cần export draw() hoặc create() hợp lệ");
    }
    effects.set(name, effect);
    return { file: path, effect: mod.meta?.name ?? name };
  } catch (error) {
    const failure = fxError(path, "Không tải được", error);
    if (chargedNames.includes(name) || name === chargeFlash) warnCharge(name, failure);
    if (!requiredNames.has(name)) return null;
    console.error(failure);
    throw failure;
  }
})).then((results) => {
  console.table(results.flatMap(({ status, value }) => status === "fulfilled" && value ? [value] : []));
  console.log(`[Charged K] fx/: ${Object.entries(chargedFx).map(([id, phases]) => {
    const keys = Object.values(phases).flat().map(({ name }) => effects.has(name) ? name : `${name} (thiếu)`);
    return `${id} -> ${[...new Set(keys)].join(" + ")}`;
  }).join(" | ")}`);
  const failed = results.filter(({ status }) => status === "rejected");
  if (failed.length) throw new AggregateError(failed.map(({ reason }) => reason),
    `[PixelFX] ${failed.length} asset lỗi. ${failed[0].reason.message}`);
});

export function createFxManager(width, height) {
  const active = [];
  const buffers = new Map();
  let aura = null;

  function bufferFor(scaleX, scaleY = scaleX) {
    const key = `${scaleX}/${scaleY}`;
    if (buffers.has(key)) return buffers.get(key);
    const buffer = document.createElement("canvas");
    // One extra native pixel covers a viewport edge not aligned to the scaled grid.
    const w = buffer.width = Math.ceil(width / scaleX) + 1;
    const h = buffer.height = Math.ceil(height / scaleY) + 1;
    const ctx = buffer.getContext("2d");
    if (!ctx) throw new Error("Không tạo được Canvas 2D cho PixelFX");
    ctx.imageSmoothingEnabled = false;
    const surface = { buffer, ctx, frame: createFrame(w, h), pixels: ctx.createImageData(w, h) };
    buffers.set(key, surface);
    return surface;
  }

  function play(name, x, y, { dir = 1, lifetime, scale = 1, opacity = 1, follow, startAt = 0,
    strength, chargeStyle, group = "combat", layer, screen = false, timeRate = 1,
    fadeIn = 0, fadeOut = 0, ...options } = {}) {
    const effect = effects.get(name);
    if (!effect) {
      throw new Error(`[PixelFX] Không thể phát ${assetPath(name)}: module chưa tải hoặc không có trong manifest`);
    }
    try {
      // Bucket large fractional zooms; a subpixel scale needs a larger native buffer.
      const scaleX = scale * (chargeStyle?.stretchX ?? 1), scaleY = scale * (chargeStyle?.stretchY ?? 1);
      const bucket = (zoom) => Math.min(zoom, Math.max(0.25, Math.floor(zoom * 4) / 4));
      const surface = bufferFor(bucket(scaleX), bucket(scaleY));
      const instance = createFx(effect, { ...options, x: 0, y: 0, flip: dir < 0 });
      if (startAt > 0) instance.update(startAt);
      const rate = timeRate;
      const entry = { name, instance, surface, x, y, scaleX, scaleY, opacity, follow, strength, chargeStyle, rate, group, layer, screen,
        startAt, fadeIn, fadeOut,
        offsetX: chargeStyle ? x - (follow?.x ?? x) : 0, offsetY: y - (follow?.y ?? y),
        end: lifetime === undefined ? effect.meta?.duration ?? 1 : startAt + lifetime * rate };
      active.push(entry);
      return () => {
        const index = active.indexOf(entry);
        if (index !== -1) active.splice(index, 1);
      };
    } catch (error) {
      throw fxError(assetPath(name), "Không khởi tạo được", error);
    }
  }

  function playChargeLayer(asset, x, y, { dir = 1, scale = 1, opacity = 1, follow, lifetime, strength } = {}) {
    const { name, x: dx = 0, y: dy = 0, nativeX = 0, nativeY = 0, stretchX = 1, stretchY = 1,
      quarterTurn = false, timeRate = 1, opacity: alpha = 1, scale: zoom = scale, ...options } = asset;
    const angle = quarterTurn ? dir * Math.PI / 2 : 0;
    const px = x + dir * dx + (quarterTurn ? -dir * nativeY : dir * nativeX) * zoom * stretchX;
    const py = y + dy + (quarterTurn ? nativeX : nativeY) * zoom * stretchY;
    try {
      return play(name, px, py, { dir, follow, strength, lifetime, ...options, angle, timeRate,
        blade: options.sword ? follow?.swordBlade : undefined,
        scale: zoom, opacity: opacity * alpha, chargeStyle: { stretchX, stretchY } });
    } catch (error) {
      warnCharge(name, error);
      return null;
    }
  }

  function playCharged(id, phase, x, y, options = {}) {
    const assets = phase === "flash" ? [{ name: chargeFlash, height: 0, startAt: 0.025,
      lifetime: 0.105, scale: 0.8, opacity: 0.52 }]
      : chargedFx[id]?.[phase];
    if (!assets?.length) {
      warnCharge(`${id}/${phase}`);
      return null;
    }
    const stops = assets.map((asset) => playChargeLayer(asset, x, y, options)).filter(Boolean);
    return stops.length ? () => stops.forEach((stop) => stop()) : null;
  }

  function setCharge(actor, id, progress) {
    if (!actor || aura?.actor !== actor || aura.id !== id) {
      aura?.stop?.();
      aura = null;
      if (!actor) return;
      const charge = { actor, id, progress };
      charge.stop = playCharged(id, "aura", actor.x, actor.y, {
        follow: actor, lifetime: Infinity, strength: () => charge.progress,
      });
      aura = charge;
    }
    if (aura) aura.progress = progress;
  }

  function update(dt) {
    if (dt <= 0) return;
    for (let i = active.length - 1; i >= 0; i--) {
      const { name, instance, end, rate, chargeStyle } = active[i];
      const remaining = end - instance.t;
      if (dt * rate >= remaining) active.splice(i, 1);
      else {
        try { instance.update(dt * rate); }
        catch (error) {
          if (!chargeStyle) throw fxError(assetPath(name), "Không cập nhật được", error);
          warnCharge(name, error);
          active.splice(i, 1);
        }
      }
    }
  }

  function draw(ctx, view, group = "combat") {
    if (!active.length) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    try {
      for (const entry of active) {
        if (entry.group !== group) continue;
        const { name, instance, surface, x, y, scaleX, scaleY, opacity, follow, offsetX, offsetY, strength, chargeStyle, layer, screen } = entry;
        const { buffer, ctx: bufferCtx, frame, pixels } = surface;
        const screenX = Math.round((follow?.x === undefined ? x : follow.x + offsetX) - (screen ? 0 : view));
        const screenY = Math.round(follow?.y === undefined ? y : follow.y + offsetY);
        // Draw around the effect's native origin, then enlarge the pixels without scaling world positions.
        frame.ox = Math.floor(-screenX / scaleX);
        frame.oy = Math.floor(-screenY / scaleY);
        clearFrame(frame);
        const progress = strength?.();
        if (progress !== undefined) instance.options.light = 0.35 + 0.9 * progress;
        try { instance.draw(frame, layer); }
        catch (error) {
          if (!chargeStyle) throw fxError(assetPath(name), "Không render được", error);
          warnCharge(name, error);
          continue;
        }
        composite(frame, pixels.data);
        bufferCtx.putImageData(pixels, 0, 0);
        const fadeIn = entry.fadeIn ? Math.min(1, (instance.t - entry.startAt) / entry.rate / entry.fadeIn) : 1;
        const fadeOut = entry.fadeOut ? Math.min(1, (entry.end - instance.t) / entry.rate / entry.fadeOut) : 1;
        ctx.globalAlpha = opacity * fadeIn * fadeOut * (progress === undefined ? 1 : 0.4 + 0.55 * progress);
        const snap = Math.round;
        ctx.drawImage(buffer, snap(screenX + frame.ox * scaleX), snap(screenY + frame.oy * scaleY),
          snap(frame.w * scaleX), snap(frame.h * scaleY));
      }
    } finally {
      ctx.restore();
    }
  }

  return { play, playCharged, setCharge, update, draw, reset: () => { active.length = 0; aura = null; } };
}