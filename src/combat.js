"use strict";

const Combat = (() => {
  function fighter(maxHp, width, height) {
    return { maxHp, hp: maxHp, width, height, invulnerable: 0, flash: 0, knockback: 0 };
  }

  function tick(actor, dt) {
    actor.invulnerable = Math.max(0, actor.invulnerable - dt);
    actor.flash = Math.max(0, actor.flash - dt);
    const push = actor.knockback * dt;
    actor.knockback *= Math.max(0, 1 - 10 * dt);
    return push;
  }

  function damage(actor, amount, direction, force, iFrames) {
    if (actor.hp === 0 || actor.invulnerable > 0) return false;
    actor.hp = Math.max(0, actor.hp - amount);
    actor.knockback = direction * force;
    actor.invulnerable = iFrames;
    actor.flash = 0.24;
    return true;
  }

  // x is the actor's center and y is the position of its feet, in world coordinates.
  function body(actor) {
    return { left: actor.x - actor.width / 2, right: actor.x + actor.width / 2, top: actor.y - actor.height, bottom: actor.y };
  }

  function sword(actor, frame) {
    const reach = frame === 1 ? 43 : frame === 5 || frame === 6 ? 34 : 0;
    if (!reach) return null;
    return {
      left: actor.x - (actor.dir < 0 ? reach : 4),
      right: actor.x + (actor.dir > 0 ? reach : 4),
      top: actor.y - 46,
      bottom: actor.y - 5,
    };
  }

  function overlaps(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  return { fighter, tick, damage, body, sword, overlaps };
})();