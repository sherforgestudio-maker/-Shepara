/* =========================================================
   SHEPARA — entry point
   Reads scroll + pointer, drives the WebGL stage, the golden
   cursor and the scroll-linked text.
   ========================================================= */
import { createCursor } from "./cursor.js";

const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const isMobile = !finePointer || window.innerWidth < 760;

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ---------- Pointer state shared by the stage and the cursor ---------- */
const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, nx: 0, ny: 0, active: false };

function setPointer(x, y) {
  pointer.x = x;
  pointer.y = y;
  pointer.nx = (x / window.innerWidth) * 2 - 1;
  pointer.ny = (y / window.innerHeight) * 2 - 1;
  pointer.active = true;
}

/* ---------- Scroll progress ---------- */
let target = 0;   // real scroll position, 0..1
let progress = 0; // smoothed value used for animation

const sections = {
  interlude: document.querySelector(".interlude"),
  finale: document.querySelector(".finale"),
};

// ?p=0.5 previews 50% of the scroll story without scrolling (used for screenshots/testing)
const preview = parseFloat(new URLSearchParams(location.search).get("p"));
let previewY = null;

function readScroll() {
  const max = root.scrollHeight - window.innerHeight;
  if (!Number.isNaN(preview)) {
    previewY = clamp01(preview) * max;
    document.querySelector("main").style.transform = `translateY(${-previewY}px)`;
  }
  const scrollY = previewY === null ? window.scrollY : previewY;
  target = max > 0 ? clamp01(scrollY / max) : 0;

  // Text: values the CSS turns into opacity / transforms
  const vh = window.innerHeight;
  root.style.setProperty("--hero", clamp01(scrollY / (vh * 0.85)).toFixed(4));

  const a = sections.interlude.getBoundingClientRect();
  const ap = clamp01((vh - a.top) / (a.height + vh));
  root.style.setProperty("--interlude", (smooth(0.18, 0.38, ap) * (1 - smooth(0.62, 0.82, ap))).toFixed(4));

  const f = sections.finale.getBoundingClientRect();
  root.style.setProperty("--finale", smooth(0.35, 0.95, (vh - f.top) / vh).toFixed(4));
}

/* ---------- Stage (WebGL) ---------- */
let stage = null;

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch (e) {
    return false;
  }
}

async function startStage() {
  if (!webglAvailable()) throw new Error("WebGL not available");
  const { createExperience } = await import("./scene.js");
  stage = createExperience(document.getElementById("stage"), { reduceMotion, isMobile });
  root.classList.remove("no-webgl"); // in case the safety net in index.html fired on a slow connection
}

/* ---------- Cursor / touch ---------- */
const useCursor = finePointer && !reduceMotion;
const cursor = reduceMotion ? null : createCursor(document.getElementById("fx"), pointer, { useCursor });

if (useCursor) {
  root.classList.add("custom-cursor");
  window.addEventListener("mousemove", (e) => {
    setPointer(e.clientX, e.clientY);
    cursor.moved(e.clientX, e.clientY, false);
  }, { passive: true });
  root.addEventListener("mouseleave", () => (pointer.active = false));
} else if (!reduceMotion) {
  window.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    setPointer(t.clientX, t.clientY);
    cursor.burst(t.clientX, t.clientY);
  }, { passive: true });
  window.addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    setPointer(t.clientX, t.clientY);
    cursor.moved(t.clientX, t.clientY, true);
  }, { passive: true });
  window.addEventListener("touchend", () => (pointer.active = false));
}

/* ---------- Magnetic elements (the scroll cue) ---------- */
const magnets = useCursor ? [...document.querySelectorAll("[data-magnetic]")] : [];
function updateMagnets() {
  magnets.forEach((el) => {
    const r = el.getBoundingClientRect();
    const dx = pointer.x - (r.left + r.width / 2);
    const dy = pointer.y - (r.top + r.height / 2);
    const pull = pointer.active ? smooth(140, 20, Math.hypot(dx, dy)) : 0;
    el.style.transform = `translate(${(dx * 0.3 * pull).toFixed(1)}px, ${(dy * 0.3 * pull).toFixed(1)}px)`;
  });
}

/* ---------- Main loop ---------- */
let last = performance.now();
let slowFrames = 0;
let frameCount = 0;
let lastRendered = -1;

function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (reduceMotion) {
    progress = target;
  } else {
    progress += (target - progress) * (1 - Math.exp(-dt * 5));
  }

  if (stage) {
    // reduced motion: only re-render when the scroll changes
    if (!reduceMotion || Math.abs(progress - lastRendered) > 0.0001) {
      stage.update(dt, progress, pointer);
      lastRendered = progress;
    }

    // adaptive quality: drop resolution once if the device struggles
    frameCount++;
    if (frameCount > 120 && frameCount < 400 && dt > 1 / 35) slowFrames++;
    if (slowFrames === 60) {
      stage.lowerQuality();
      slowFrames++;
    }
  } else if (root.classList.contains("no-webgl")) {
    root.style.setProperty("--open", smooth(0.05, 0.7, progress).toFixed(4));
  }

  if (cursor) cursor.update(dt);
  updateMagnets();
  requestAnimationFrame(tick);
}

/* ---------- Start ---------- */
window.addEventListener("scroll", readScroll, { passive: true });
window.addEventListener("resize", () => {
  readScroll();
  if (stage) {
    stage.resize();
    lastRendered = -1;
  }
  if (cursor) cursor.resize();
});

readScroll();
progress = target;

startStage()
  .catch((err) => {
    console.warn("SHEPARA: using the lightweight fallback.", err);
    root.classList.add("no-webgl");
  })
  .finally(() => {
    root.classList.remove("is-loading");
    requestAnimationFrame(tick);
  });
