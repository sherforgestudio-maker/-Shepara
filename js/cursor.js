/* =========================================================
   Golden cursor (mouse) and touch shimmer (phones), drawn on a
   transparent 2D canvas above the page.
   ========================================================= */

const GOLD = "212, 175, 55";
const SOFT_GOLD = "232, 200, 120";
const IVORY = "255, 244, 214";

const random = (min, max) => Math.random() * (max - min) + min;

export function createCursor(canvas, pointer, { useCursor }) {
  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let time = 0;
  let fade = 0;

  const trail = Array.from({ length: 6 }, () => ({ x: pointer.x, y: pointer.y }));
  const orbiters = [0, 1, 2].map((i) => ({
    angle: random(0, Math.PI * 2),
    speed: random(1.8, 3.2) * (i % 2 ? -1 : 1),
    radius: 16 + i * 7,
    size: random(2, 3.2),
    blink: random(1.5, 3),
    phase: random(0, Math.PI * 2),
  }));
  const sparks = [];
  const lastSpawn = { x: 0, y: 0 };

  // Pre-rendered soft glow, reused as a stamp
  const glow = document.createElement("canvas");
  glow.width = glow.height = 64;
  const g = glow.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${IVORY}, 1)`);
  grad.addColorStop(0.2, `rgba(${SOFT_GOLD}, 0.6)`);
  grad.addColorStop(0.5, `rgba(${GOLD}, 0.15)`);
  grad.addColorStop(1, `rgba(${GOLD}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  function drawGlow(x, y, size, alpha) {
    if (alpha <= 0.005) return;
    ctx.globalAlpha = Math.min(alpha, 1);
    ctx.drawImage(glow, x - size / 2, y - size / 2, size, size);
  }

  // Four-point star
  function drawSparkle(x, y, size, alpha, rotation) {
    if (alpha <= 0.005) return;
    const c = size * 0.14;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha = Math.min(alpha, 1);
    ctx.fillStyle = `rgb(${IVORY})`;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(c, -c, size, 0);
    ctx.quadraticCurveTo(c, c, 0, size);
    ctx.quadraticCurveTo(-c, c, -size, 0);
    ctx.quadraticCurveTo(-c, -c, 0, -size);
    ctx.fill();
    ctx.restore();
  }

  function spark(x, y, speed) {
    return {
      x: x + random(-4, 4),
      y: y + random(-4, 4),
      vx: random(-24, 24) * speed,
      vy: random(-30, 12) * speed,
      life: 0,
      maxLife: random(0.6, 1.2),
      size: random(0.8, 2),
      rotation: random(0, Math.PI),
      phase: random(0, Math.PI * 2),
      sparkle: Math.random() < 0.35,
    };
  }

  // Called by main.js when the pointer moves; leaves particles along the path
  function moved(x, y, isTouch) {
    const spacing = isTouch ? 22 : 14;
    const max = isTouch ? 40 : 60;
    if (fade < 0.01 && !isTouch) trail.forEach((t) => { t.x = x; t.y = y; });
    const dx = x - lastSpawn.x;
    const dy = y - lastSpawn.y;
    if (dx * dx + dy * dy < spacing * spacing) return;
    lastSpawn.x = x;
    lastSpawn.y = y;
    if (sparks.length < max) sparks.push(spark(x, y, 1));
  }

  function burst(x, y) {
    lastSpawn.x = x;
    lastSpawn.y = y;
    for (let i = 0; i < 6 && sparks.length < 40; i++) sparks.push(spark(x, y, 1.6));
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawCursor(dt) {
    fade += ((pointer.active ? 1 : 0) - fade) * Math.min(1, dt * 6);
    if (fade < 0.01) return;

    // trailing stars: each point follows the one in front of it
    trail.forEach((t, i) => {
      const target = i === 0 ? pointer : trail[i - 1];
      const ease = Math.min(1, (i === 0 ? 21 : 18) * dt);
      t.x += (target.x - t.x) * ease;
      t.y += (target.y - t.y) * ease;
    });
    const head = trail[0];

    drawGlow(head.x, head.y, 160, 0.14 * fade);
    for (let i = 1; i < trail.length; i++) {
      const k = 1 - i / trail.length;
      drawSparkle(trail[i].x, trail[i].y, 1.5 + 3 * k, 0.8 * k * fade, time * 0.8 + i);
    }

    orbiters.forEach((o) => {
      o.angle += o.speed * dt;
      const r = o.radius + Math.sin(time * 2 + o.phase) * 3;
      const x = head.x + Math.cos(o.angle) * r;
      const y = head.y + Math.sin(o.angle) * r * 0.85;
      const blink = 0.5 + 0.5 * Math.sin(time * o.blink + o.phase);
      drawGlow(x, y, 12, 0.5 * blink * fade);
      drawSparkle(x, y, o.size, blink * fade, time);
    });

    // precise dot + thin gold ring
    ctx.globalAlpha = fade;
    ctx.fillStyle = `rgb(${IVORY})`;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.4 * fade;
    ctx.strokeStyle = `rgb(${GOLD})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  function update(dt) {
    time += dt;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    if (useCursor) drawCursor(dt);

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 1.2;
      p.vy = p.vy * (1 - dt * 1.2) - 10 * dt; // drift upward, like scent

      const alpha = (1 - p.life / p.maxLife) * (0.7 + 0.3 * Math.sin(p.life * 24 + p.phase));
      if (p.sparkle) drawSparkle(p.x, p.y, p.size * 2.2, alpha, p.rotation + p.life * 2);
      else drawGlow(p.x, p.y, p.size * 6, alpha * 0.8);
    }
    ctx.globalAlpha = 1;
  }

  resize();
  return { update, resize, moved, burst };
}
