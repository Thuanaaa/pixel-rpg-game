const TAU = Math.PI * 2;
const MAX_SPARKS = 16;
const EDGE = "#d44728";

export function createFireCharge(actor) {
  const sparks = [];
  let angle = 0, age = 0, emit = 0;

  function update(dt, t) {
    age += dt;
    angle = (angle + dt * (4 + t * 8)) % TAU;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.life -= dt;
      if (spark.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      spark.vy += 340 * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      if (spark.y >= spark.floor && spark.vy > 0) {
        spark.y = spark.floor;
        spark.vy *= -0.28;
        spark.life = Math.min(spark.life, 0.07);
      }
    }

    emit -= dt;
    if (emit > 0) return;
    emit = 0.15 - 0.10 * t;
    for (const side of [-1, 1]) {
      if (sparks.length >= MAX_SPARKS) break;
      const life = 0.24 + Math.random() * 0.11;
      sparks.push({ x: actor.x + side * (5 + Math.random() * 5), y: actor.y - 1,
        floor: actor.y, vx: side * (20 + Math.random() * 25), vy: -26 - Math.random() * 19, life, maxLife: life });
    }
  }

  function draw(ctx, view, t) {
    const x = Math.round(actor.x - view), y = Math.round(actor.y - actor.height * 0.48);
    const warm = t < 0.35 ? "#fa6231" : "#ffac43";
    const hot = t > 0.75 ? "#fff5c9" : t < 0.35 ? "#ff8a43" : "#ffd472";
    const breath = Math.sin(age * 7);
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Thin pixel ellipse: warm outline, with the brightest pixels facing inward.
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.18 + 0.20 * t;
    for (let step = 0; step < 48; step++) {
      const a = step * TAU / 48, dx = Math.cos(a), dy = Math.sin(a);
      ctx.fillStyle = EDGE;
      ctx.fillRect(Math.round(x + dx * 12), Math.round(y + dy * 16), 1, 1);
      ctx.fillStyle = dy < 0.3 ? warm : hot;
      ctx.fillRect(Math.round(x + dx * 11), Math.round(y + dy * 15), 1, 1);
    }
    ctx.globalCompositeOperation = "source-over";

    const count = 6 + Math.floor(4 * t);
    for (let i = 0; i < count; i++) {
      const a = angle + i * TAU / count;
      const px = Math.round(x + Math.cos(a) * (20 - 7 * t + 1.6 * breath));
      const py = Math.round(y + Math.sin(a) * (16 - 5 * t + breath));
      const flicker = 0.5 + 0.5 * Math.sin(age * 24 + i * 2.4);
      const tip = Number(flicker > 0.5);
      ctx.globalAlpha = (0.24 + 0.68 * t) * (0.55 + 0.45 * flicker);
      ctx.fillStyle = EDGE;
      ctx.fillRect(px - 1, py - 1, 3, 3);
      ctx.fillStyle = warm;
      ctx.fillRect(px, py - 2 - tip, 1, 3 + tip);
      ctx.fillStyle = hot;
      ctx.fillRect(px, py, 1, 1);
    }

    for (const spark of sparks) {
      const px = Math.round(spark.x - view), py = Math.round(spark.y);
      ctx.globalAlpha = (0.3 + 0.6 * t) * spark.life / spark.maxLife;
      ctx.fillStyle = EDGE;
      ctx.fillRect(px - Math.sign(spark.vx), py + 1, 1, 1);
      ctx.fillStyle = spark.life > spark.maxLife * 0.6 ? hot : warm;
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.restore();
  }

  return { update, draw };
}