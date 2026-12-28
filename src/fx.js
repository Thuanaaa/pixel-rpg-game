"use strict";

const FX = (() => {
  const hits = [];
  const HIT_TIME = 0.48;

  function reset() {
    hits.length = 0;
  }

  function hit(x, y, amount, color = "#fff1cb", spark = true) {
    if (hits.length >= 12) hits.shift();
    hits.push({ x, y, amount, color, spark, age: 0 });
  }

  function update(dt) {
    for (let i = hits.length - 1; i >= 0; i--) {
      hits[i].age += dt;
      if (hits[i].age >= HIT_TIME) hits.splice(i, 1);
    }
  }

  function statusTint(status) {
    switch (status?.element.id) {
      case "fire": return "#fa673b40";
      case "ice": return "#6abcf8a6";
      case "shock": return "#ab9aff61";
      case "shadow": return "#653f956e";
      case "holy": return "#f8cb684f";
      default: return null;
    }
  }

  // A single small motif follows the boar; never obscure its silhouette or HP bar.
  function drawStatus(ctx, status, x, y) {
    if (!status) return;
    const { element, age } = status;
    const [edge, body, light] = element.colors;
    const beat = Math.floor(age * 10) % 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (element.duration - age) / 0.18);
    if (element.id === "fire") {
      for (const [dx, dy, sway] of [[-10, -8, 1], [7, -13, -1]]) {
        ctx.fillStyle = edge;
        ctx.fillRect(x + dx, y + dy - 2, 5, 4);
        ctx.fillStyle = body;
        ctx.fillRect(x + dx + 1, y + dy - 4 - beat, 3, 5 + beat);
        ctx.fillRect(x + dx + 2 + sway, y + dy - 6 - beat, 1, 2);
        ctx.fillStyle = light;
        ctx.fillRect(x + dx + 2, y + dy - 1, 1, 2);
      }
    } else if (element.id === "ice") {
      ctx.fillStyle = edge;
      ctx.fillRect(x - 14, y - 5, 28, 4);
      ctx.fillStyle = body;
      ctx.fillRect(x - 14, y - 7, 28, 3);
      ctx.fillRect(x - 12, y - 12, 4, 5);
      ctx.fillRect(x + 7, y - 10, 4, 3);
      ctx.fillStyle = light;
      ctx.fillRect(x - 11, y - 11, 1, 5);
      ctx.fillRect(x + 8, y - 9, 1, 4);
    } else if (element.id === "shock") {
      const dx = x + (beat ? 8 : -12);
      ctx.fillStyle = edge;
      ctx.fillRect(dx - 1, y - 24, 8, 5);
      ctx.fillStyle = light;
      ctx.fillRect(dx + 3, y - 27, 3, 4);
      ctx.fillRect(dx, y - 23, 6, 2);
      ctx.fillRect(dx, y - 21, 2, 4);
    } else if (element.id === "shadow") {
      ctx.fillStyle = edge;
      ctx.fillRect(x - 13, y - 4, 26, 3);
      ctx.fillStyle = body;
      ctx.fillRect(x - 10, y - 7 + beat, 5, 3);
      ctx.fillRect(x + 5, y - 7 + beat, 5, 3);
    } else if (element.id === "holy") {
      ctx.fillStyle = edge;
      ctx.fillRect(x - 4, y - 26, 9, 5);
      ctx.fillRect(x - 2, y - 28, 5, 9);
      ctx.fillStyle = light;
      ctx.fillRect(x - 2, y - 25, 5, 3);
      ctx.fillRect(x, y - 27, 1, 7);
    }
    ctx.restore();
  }

  function drawCharge(ctx, element, x, y, progress, age) {
    x = Math.round(x);
    y = Math.round(y);
    const [edge, body, light] = element.colors;
    const count = 5 + Math.floor(7 * progress);
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.55 * progress;
    for (let i = 0; element.id !== "fire" && i < count; i++) {
      const angle = age * 7 + i * 2.39996;
      const px = x + Math.round(Math.cos(angle) * (15 + 9 * progress));
      const py = y - 7 - (i % 4) * 8 + Math.round(Math.sin(angle) * 5);
      ctx.fillStyle = edge;
      ctx.fillRect(px - 1, py - 1, 3, 3);
      ctx.fillStyle = i % 2 ? light : body;
      ctx.fillRect(px, py, 1 + Number(progress > 0.7), 1);
    }
    ctx.restore();

    ctx.fillStyle = "#201b29";
    ctx.fillRect(x - 15, y + 4, 30, 4);
    ctx.fillStyle = edge;
    ctx.fillRect(x - 14, y + 5, 28, 2);
    const filled = Math.floor(28 * progress);
    if (filled) {
      ctx.fillStyle = light;
      ctx.fillRect(x - 14, y + 5, filled, 2);
    }
  }

  function drawSeal(ctx, x, y, remaining) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, remaining * 5);
    ctx.fillStyle = "#391b54";
    ctx.fillRect(x - 8, y - 29, 16, 3);
    ctx.fillRect(x - 5, y - 34, 10, 12);
    ctx.fillStyle = "#a269e5";
    ctx.fillRect(x - 7, y - 28, 14, 1);
    ctx.fillRect(x - 3, y - 33, 6, 1);
    ctx.fillRect(x - 3, y - 24, 6, 1);
    ctx.fillRect(x - 4, y - 32, 1, 8);
    ctx.fillRect(x + 3, y - 32, 1, 8);
    ctx.fillStyle = "#f2d6ff";
    ctx.fillRect(x - 1, y - 30, 2, 5);
    ctx.restore();
  }

  function draw(ctx, view) {
    ctx.save();
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#282022";
    for (const hit of hits) {
      const x = Math.round(hit.x - view), y = Math.round(hit.y);
      ctx.fillStyle = hit.color;
      if (hit.spark && hit.age < 0.1) {
        const distance = 3 + Math.floor(hit.age * 32);
        ctx.globalAlpha = 1 - hit.age / 0.1;
        ctx.fillRect(x - distance, y - 2, 2, 2);
        ctx.fillRect(x + distance, y + 1, 2, 2);
        ctx.fillRect(x, y - distance, 2, 2);
      }
      ctx.globalAlpha = Math.min(1, (HIT_TIME - hit.age) / 0.16);
      const labelY = y - 25 - Math.round(hit.age * 13);
      ctx.strokeText(String(hit.amount), x, labelY);
      ctx.fillText(String(hit.amount), x, labelY);
    }
    ctx.restore();
  }

  return { reset, hit, update, statusTint, drawStatus, drawCharge, drawSeal, draw };
})();