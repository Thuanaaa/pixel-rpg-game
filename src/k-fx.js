const TAU = Math.PI * 2;
const MAX_BURSTS = 18;
const FULL_TIER = 0.85;
const colors = {
  fire: ["#941f29", "#ff6534", "#ffba59", "#fff0ae"],
  ice: ["#295485", "#60bbec", "#b4ecff", "#f1fdff"],
  shock: ["#443096", "#8567ef", "#c2afff", "#fff8ff"],
  shadow: ["#1b0a27", "#694097", "#bf6de7", "#f5c4ff"],
  holy: ["#a26422", "#f2b84e", "#ffe393", "#fffbdd"],
};

export function chargedKProfile(ratio) {
  return { ratio, tier: ratio >= FULL_TIER ? 2 : Number(ratio >= 0.5),
    scale: 2.15 + 1.10 * ratio, halfWidth: 10 + 8 * ratio, halfHeight: 10 + 6 * ratio,
    blastScale: 1.25 + ratio * 0.85, trailLength: 42 + 36 * ratio, trailWidth: 5 + 5 * ratio };
}

function shape(ctx, color, ax, ay, bx, by, cx, cy, dx, dy) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  if (dx !== undefined) ctx.lineTo(dx, dy);
  ctx.fill();
}

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function ring(ctx, color, x, y, rx, ry, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.stroke();
}

function shard(ctx, palette, x, y, length, width) {
  const [edge, body, light, core] = palette;
  shape(ctx, edge, x - length, y, x - length * 0.55, y - width, x, y, x - length * 0.55, y + width);
  shape(ctx, body, x - length * 0.94, y, x - length * 0.55, y - width * 0.83, x, y);
  shape(ctx, light, x - length * 0.66, y + 1, x - length * 0.52, y - width * 0.44, x, y);
  rect(ctx, core, x - length * 0.5, y - 1, length * 0.17, 1);
}

function zigzag(ctx, color, x, y, dx, dy, spread, phase, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i < 6; i++) {
    ctx.lineTo(x + dx * i / 6, y + dy * i / 6 + Math.sin(i * 7.1 + phase) * spread);
  }
  ctx.lineTo(x + dx, y + dy);
  ctx.stroke();
}

function crescent(ctx, palette, radius, angle) {
  const [edge, body, light] = palette;
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.quadraticCurveTo(radius * 0.2, -radius * 1.2, -radius, 0);
  ctx.quadraticCurveTo(-radius * 0.12, -radius * 0.38, radius, 0);
  ctx.fillStyle = edge;
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(radius * 0.7, -radius * 0.16);
  ctx.quadraticCurveTo(0, -radius * 0.8, -radius * 0.54, -radius * 0.34);
  ctx.strokeStyle = light;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

const travel = {
  fire(ctx, shot, p, distance, floor) {
    const [edge, body, light, core] = p;
    const { trailLength: length, trailWidth: width, age, tier } = shot;
    const burnt = Math.min(distance, length * 1.45);
    for (let i = 0; i < 7 + tier * 2; i++) {
      const f = i / (7 + tier * 2);
      const x = -burnt * f;
      const flame = 4 + (1 - f) * (width + 5) + Math.sin(age * 50 - i * 2) * 3;
      ctx.globalAlpha = (1 - f) * 0.82;
      rect(ctx, edge, x - burnt / 8, floor - 2, burnt / 7, 3);
      shape(ctx, body, x - 8, floor - 1, x + 4, floor - flame, x + 7, floor - 1);
      shape(ctx, light, x - 3, floor - 1, x + 4, floor - flame * 0.63, x + 5, floor - 1);
    }
    ctx.globalAlpha = 1;
    const w = width * 1.6;
    shape(ctx, edge, -length, w * 0.55, -length * 0.34, -w, length * 0.33, -w * 0.35, 2, w);
    shape(ctx, body, -length * 0.84, w * 0.36, -length * 0.26, -w * 0.78, length * 0.33, -w * 0.35, 1, w * 0.7);
    shape(ctx, light, -length * 0.59, w * 0.26, -length * 0.13, -w * 0.44, length * 0.28, -w * 0.36, -4, w * 0.4);
    shape(ctx, core, -length * 0.3, 1, 1, -w * 0.3, length * 0.22, -w * 0.35);
    for (let i = 0; i < tier * 2; i++) rect(ctx, i % 2 ? core : light, -length * (0.25 + i * 0.16), -w - 3 - i, 9, 2);
  },
  ice(ctx, shot, p) {
    const { trailLength: length, trailWidth: width, age, tier } = shot;
    for (let i = 0; i < 7 + tier * 2; i++) {
      ctx.globalAlpha = 0.28 - i * 0.017;
      const x = -length * (0.3 + i * 0.12);
      const y = Math.sin(age * 24 + i * 1.7) * width + i * 0.5;
      rect(ctx, p[1 + i % 2], x, y, length * 0.28, width * 0.7);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 2 + tier; i++) {
      const side = i % 2 ? 1 : -1;
      shard(ctx, p, -6 - i * 4, side * (width + 3 + Math.floor(i / 2) * 6), length * 0.56, width * 0.64);
    }
    shard(ctx, p, 9, 0, length * 0.9, width * 1.25);
  },
  shock(ctx, shot, p, distance) {
    const { trailLength: length, trailWidth: width, age, tier } = shot;
    const phase = Math.floor(age * 46) * 1.9;
    const start = -distance;
    ctx.globalAlpha *= 0.72;
    zigzag(ctx, p[1], start, 0, distance, 0, width * 2, phase, width * 0.66);
    zigzag(ctx, p[2], start, 0, distance, 0, width * 1.65, phase + 2.2, 1.5);
    if (tier) zigzag(ctx, p[1], start, 0, distance, 0, width * 2.9, phase + 4.1, 1.5);
    const tip = Math.floor(age * 46) % 2 ? 17 : 10;
    shape(ctx, p[2], -length * 0.66, 0, -4, -width * 0.64, tip, 0, -4, width * 0.64);
    shape(ctx, p[3], -length * 0.42, 0, 0, -2, tip, 0, 0, 2);
    for (let i = 0; i <= tier; i++) rect(ctx, p[2 + i % 2], -12 - 13 * i, (i % 2 ? 1 : -1) * width * 2.3, 13 + i * 2, 2);
  },
  shadow(ctx, shot, p) {
    const { scale, trailLength: length, trailWidth: width, age, tier } = shot;
    const angle = age * 21;
    const r = scale * 8;
    for (let i = 0; i < 3 + tier * 2; i++) {
      ctx.globalAlpha = 0.25 - i * 0.025;
      const x = -length * (0.25 + i * 0.12);
      ring(ctx, p[i % 3], x, Math.sin(angle - i) * 4, width * 1.4, r * (0.84 - i * 0.08), 3);
    }
    ctx.globalAlpha = 0.85;
    ring(ctx, p[0], 0, 0, r * 0.78, r * 0.78, 4);
    ring(ctx, p[1], 0, 0, r * 0.60, r * 0.60, 1);
    ctx.globalAlpha = 1;
    crescent(ctx, p, r, angle);
    crescent(ctx, p, r, angle + Math.PI);
    shape(ctx, p[3], -width, 0, 0, -width * 0.48, width + 3, 0, 0, width * 0.48);
    if (tier === 2) ring(ctx, p[2], 0, 0, r * 1.15, r * 1.15, 1);
  },
  holy(ctx, shot, p, distance) {
    const { scale, trailLength: length, trailWidth: width, age, tier } = shot;
    const r = scale * 8;
    for (let i = 0; i < 3 + tier; i++) {
      const x = -Math.min(distance, length) * (i + 0.35) / (3 + tier);
      const flicker = 0.5 + 0.5 * Math.sin(age * 31 + i * 4);
      ctx.globalAlpha = 0.3 + flicker * 0.45;
      shape(ctx, p[1], x - 3, -52, x + 4, -65, x + 1, 6, x - 2, 9);
      rect(ctx, p[3], x, -42 * flicker - 12, 1, 32 * flicker + 10);
    }
    ctx.globalAlpha = 0.55;
    shape(ctx, p[1], -length, 0, -6, -width, 13, 0, -6, width);
    ctx.globalAlpha = 1;
    ring(ctx, p[1], 0, 0, width + 1, r, 4);
    ring(ctx, p[3], 0, 0, width + 2, r - 1, 1.5);
    rect(ctx, p[2], -length * 0.56, -1, length * 0.7, 3);
    if (tier) ring(ctx, p[2], -11, 0, width + 1, r * 0.77, 1.5);
  },
};

const impact = {
  fire(ctx, p, t, r, tier) {
    for (let i = 0; i < 3 + tier; i++) {
      const h = r * (0.57 + i * 0.17);
      const x = (i % 2 ? 1 : -1) * (i + 0.5) * r * 0.21;
      shape(ctx, p[0], x - r * 0.56, 9, x + 1, -h, x + r * 0.44, 6);
      shape(ctx, p[1], x - r * 0.34, 8, x + 3, -h * 0.83, x + r * 0.28, 5);
      shape(ctx, p[2 + i % 2], x - r * 0.13, 8, x + 4, -h * 0.58, x + r * 0.14, 4);
    }
    ring(ctx, p[2], 0, 7, r, r * 0.19, 2);
    for (let i = 0; i < 7 + tier * 3; i++) {
      rect(ctx, p[1 + i % 3], -(12 + i * 6) * t - i * 2, -8 - t * (14 + i % 4 * 13), 3 + i % 3 * 2, 2);
    }
  },
  ice(ctx, p, t, r, tier) {
    ctx.save();
    ctx.globalAlpha *= 0.52;
    for (let i = 0; i < 5 + tier; i++) {
      const x = (i % 2 ? 1 : -1) * (8 + i * 2 + r * t);
      rect(ctx, p[1 + i % 2], x - r * 0.3, 6 + i % 3 * 3, r * 0.72, 2 + i % 3);
    }
    ctx.restore();
    for (let i = 0; i < 7 + tier * 2; i++) {
      const a = -Math.PI + i * 2.39996;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(r * (0.35 + t * (0.55 + i % 3 * 0.3)), 0);
      shard(ctx, p, 8 + i % 3, 0, (10 + i % 4 * 3) * (1 - t * 0.45), 2 + i % 3);
      ctx.restore();
    }
    ring(ctx, p[2], 0, 0, r * 0.74, r * 0.52, 1.5);
  },
  shock(ctx, p, t, r, tier) {
    const phase = Math.floor(t * 22) * 1.7;
    for (let i = 0; i < 5 + tier * 2; i++) {
      const a = i * TAU / (5 + tier * 2) + phase * 0.2;
      const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      zigzag(ctx, p[1], 0, 0, dx, dy, 5, phase + i, 4);
      zigzag(ctx, p[3], 0, 0, dx, dy, 5, phase + i, 1.4);
      zigzag(ctx, p[2], dx * 0.62, dy * 0.62, dx * 0.32 - dy * 0.32, dy * 0.32 + dx * 0.32, 2, phase, 1);
    }
    shape(ctx, p[3], -12, 0, 0, -8, 12, 0, 0, 8);
  },
  shadow(ctx, p, t, r, tier) {
    const pull = Math.max(0, 1 - t / 0.44);
    const outer = r * (0.45 + pull * 0.7 + Math.max(0, t - 0.44) * 1.15);
    ctx.fillStyle = p[0];
    ctx.beginPath();
    ctx.ellipse(0, 0, outer * 0.75, outer * 0.6, 0, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 3 + tier; i++) ring(ctx, p[i % 3], 0, 0, outer * (0.55 + i * 0.18), outer * (0.38 + i * 0.14), 2);
    crescent(ctx, p, outer * 0.8, t * 15);
    crescent(ctx, p, outer * 0.8, t * 15 + Math.PI);
    for (let i = 0; i < 8 + tier * 2; i++) {
      const a = i * 2.39996 + t * 7;
      const orbit = outer * (1 + i % 4 * 0.13);
      rect(ctx, p[2 + i % 2], Math.cos(a) * orbit, Math.sin(a) * orbit * 0.8, i % 3 + 1, 2);
    }
  },
  holy(ctx, p, t, r, tier) {
    for (let i = 0; i < 3 + tier; i++) ring(ctx, p[1 + i % 3], 0, 3 - i * 3, r * (0.42 + i * 0.17), r * (0.13 + i * 0.06), 2);
    shape(ctx, p[1], -r * 0.26, 10, -r * 0.12, -r * 1.45, r * 0.17, -r * 1.38, r * 0.23, 10);
    shape(ctx, p[3], -r * 0.09, 10, 1, -r * 1.26, r * 0.09, 10);
    for (let i = 0; i < 8 + tier * 3; i++) {
      const x = Math.cos(i * 2.39996) * r * (0.28 + t * 0.68);
      const y = 8 - t * (20 + i % 5 * 10) - i % 4 * 5;
      rect(ctx, p[2 + i % 2], x, y, 2, 3 + i % 3);
    }
  },
};

export function createKFx(width) {
  const bursts = [];

  function add(kind, id, x, y, dir, life, shot) {
    if (bursts.length >= MAX_BURSTS) bursts.shift();
    bursts.push({ kind, id, x, y, dir, life, shot, age: 0 });
  }

  function tapCast(id, x, y, dir) {
    add("tap", id, x, y, dir, 0.12);
  }

  function chargedCast(shot) {
    add("cast", shot.element.id, shot.x, shot.y, shot.dir, 0.22, shot);
  }

  function chargedImpact(shot, x, y) {
    add("impact", shot.element.id, x, y, shot.dir, 0.38 + shot.ratio * 0.14, shot);
  }

  function chargedEnd(shot, x) {
    if (shot.element.id === "shock") add("trace", "shock", x, shot.y, shot.dir, 0.13, shot);
  }

  function update(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      bursts[i].age += dt;
      if (bursts[i].age >= bursts[i].life) bursts.splice(i, 1);
    }
  }

  function draw(ctx, view, shots, ground) {
    if (!shots.length && !bursts.length) return;
    for (const shot of shots) {
      const { x, y, dir, origin, element } = shot;
      const left = Math.min(x, origin) - 130, right = Math.max(x, origin) + 130;
      if (right < view || left > view + width) continue;
      ctx.save();
      ctx.translate(Math.round(x - view), Math.round(y));
      ctx.scale(dir, 1);
      travel[element.id](ctx, shot, colors[element.id], Math.abs(x - origin), ground - y);
      ctx.restore();
    }
    for (const { kind, id, x, y, dir, age, life, shot } of bursts) {
      const t = age / life;
      const left = kind === "trace" ? Math.min(x, shot.origin) : x;
      const right = kind === "trace" ? Math.max(x, shot.origin) : x;
      if (right < view - 140 || left > view + width + 140) continue;
      ctx.save();
      ctx.translate(Math.round(x - view), Math.round(y));
      ctx.scale(dir, 1);
      ctx.globalAlpha *= 1 - t;
      const p = colors[id];
      if (kind === "trace") {
        travel.shock(ctx, shot, p, Math.abs(x - shot.origin));
      } else if (kind === "impact") {
        impact[id](ctx, p, t, (9 + 6 * t) * shot.scale, shot.tier);
      } else if (kind === "tap") {
        if (id === "ice") shard(ctx, p, 2, 0, 9, 3);
        else if (id === "shock") zigzag(ctx, p[2], -8, 1, 13, -2, 2, 1, 1);
        else if (id === "holy") ring(ctx, p[2], 0, 0, 3, 6, 1);
        else shape(ctx, p[2], -7, 3, -2, -4, 5, 0);
      } else {
        const r = (4 + 7 * t) * shot.scale;
        ring(ctx, p[0], 0, 0, r * 0.55, r, 3);
        ring(ctx, p[2], 0, 0, r * 0.65, r, 1.5);
        if (id === "shadow") crescent(ctx, p, r, -t * 4);
        else if (id === "ice") shard(ctx, p, r * 0.64, 0, r + 5, 4);
        else if (id === "shock") zigzag(ctx, p[3], -r, 0, r * 2, 0, r * 0.3, t * 12, 2);
        else if (id === "holy") rect(ctx, p[3], -1, -r * 1.3, 2, r * 2.3);
        else shape(ctx, p[2], -r * 0.6, r * 0.53, r * 0.2, -r, r * 0.75, r * 0.39);
        for (let i = 0; i < 3 + shot.tier * 2; i++) {
          const a = i * 2.39996;
          rect(ctx, p[2 + i % 2], Math.cos(a) * r, Math.sin(a) * r, 2, 2);
        }
      }
      ctx.restore();
    }
  }

  return { tapCast, chargedCast, chargedImpact, chargedEnd, update, draw, reset: () => { bursts.length = 0; } };
}