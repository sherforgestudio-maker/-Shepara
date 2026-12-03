/* =========================================================
   Procedural perfume bottles (original designs, no images).
   Glass = additive reflective shell, so it shows the studio
   reflections at full strength while staying see-through.
   ========================================================= */
import * as THREE from "three";
import { liquidShader } from "./shaders.js";

/* ---------- Shared materials ---------- */
export const materials = {
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.4,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }),
  gold: new THREE.MeshStandardMaterial({
    color: new THREE.Color("#d4af37"),
    metalness: 1,
    roughness: 0.24,
    envMapIntensity: 1.4,
  }),
  lacquer: new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#0b0b0b"),
    metalness: 0.2,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
  }),
};
materials.goldFaceted = materials.gold.clone();
materials.goldFaceted.flatShading = true;

/* Liquid colors (deep edge -> bright center), display space */
const LIQUIDS = {
  amber:     ["#2e1003", "#ffb347"],
  cognac:    ["#220a02", "#e0782c"],
  champagne: ["#4d3208", "#ffcc5c"],
  smoke:     ["#050302", "#a8742c"],
};

// Liquid mesh with a backlit shader; the bounding box lets the shader
// know where the bottom, surface and sides of the liquid are.
function liquid(geometry, name, y = 0) {
  geometry.computeBoundingBox();
  const [deep, bright] = LIQUIDS[name];
  const material = new THREE.ShaderMaterial({
    ...liquidShader,
    uniforms: {
      uDeep: { value: new THREE.Color(deep).convertLinearToSRGB() },
      uBright: { value: new THREE.Color(bright).convertLinearToSRGB() },
      uGlow: { value: 1 },
      uMin: { value: geometry.boundingBox.min },
      uMax: { value: geometry.boundingBox.max },
    },
  });
  return mesh(geometry, material, y);
}

/* ---------- Geometry helpers ---------- */
function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Rounded rectangular block standing on y = 0, height h
function slab(w, d, h, r, bevel) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, r), {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 6,
    curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

function mesh(geometry, material, y = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.y = y;
  return m;
}

/* ---------- Bottle designs ---------- */
// Each returns { group, top } where top = height where the neck starts.

function columnBottle() {
  // tall octagonal crystal column, amber
  const g = new THREE.Group();
  const h = 2.35;
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, h, 8), materials.glass, h / 2));
  g.add(liquid(new THREE.CylinderGeometry(0.35, 0.35, h * 0.78, 8), "amber", h * 0.39 + 0.07));
  addNeck(g, h, "faceted");
  return g;
}

function slabBottle() {
  // classic rectangular flacon, black lacquer cap, smoky liquid
  const g = new THREE.Group();
  const h = 1.7;
  g.add(mesh(slab(1.25, 0.62, h, 0.08, 0.07), materials.glass));
  g.add(liquid(slab(1.08, 0.46, h * 0.8, 0.06, 0.05), "smoke", 0.08));
  addNeck(g, h, "lacquer");
  return g;
}

function flaskBottle() {
  // round, flat flask — a nod to the full moon behind the crescent
  const g = new THREE.Group();
  const r = 0.8;
  const body = mesh(new THREE.SphereGeometry(r, 64, 40), materials.glass, r);
  body.scale.z = 0.42;
  const perfume = liquid(new THREE.SphereGeometry(r * 0.88, 48, 32), "cognac", r);
  perfume.scale.z = 0.36;
  g.add(body, perfume);
  addNeck(g, r * 2 - 0.02, "sphere");
  return g;
}

function shoulderBottle() {
  // soft shouldered lathe bottle, champagne
  const g = new THREE.Group();
  const s = 1.05;
  const outer = [
    [0, 0], [0.5, 0], [0.57, 0.04], [0.6, 0.14], [0.62, 0.95],
    [0.6, 1.3], [0.52, 1.55], [0.34, 1.74], [0.18, 1.84], [0.15, 1.9], [0, 1.9],
  ].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  const inner = [
    [0, 0.07], [0.5, 0.07], [0.54, 0.14], [0.56, 0.95], [0.55, 1.28], [0, 1.28],
  ].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  g.add(mesh(new THREE.LatheGeometry(outer, 72), materials.glass));
  g.add(liquid(new THREE.LatheGeometry(inner, 64), "champagne"));
  addNeck(g, 1.9 * s, "tall");
  return g;
}

// Gold collar + cap on top of a bottle
function addNeck(group, top, capStyle) {
  group.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 48), materials.gold, top + 0.045));

  if (capStyle === "faceted") {
    group.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.6, 8), materials.goldFaceted, top + 0.39));
  } else if (capStyle === "lacquer") {
    group.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 48), materials.gold, top + 0.115));
    group.add(mesh(slab(0.5, 0.5, 0.46, 0.04, 0.035), materials.lacquer, top + 0.14));
  } else if (capStyle === "sphere") {
    group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 32), materials.gold, top + 0.15));
    group.add(mesh(new THREE.SphereGeometry(0.23, 48, 32), materials.gold, top + 0.42));
  } else {
    group.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.72, 48), materials.gold, top + 0.45));
    group.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 48), materials.gold, top + 0.83));
  }
}

/* ---------- Layouts ---------- */
// x, z, base y-rotation. "wide" for landscape screens, "narrow" for portrait.
export const LAYOUTS = {
  wide: [
    { x: -2.45, z: -0.6, ry: 0.35 },
    { x: -0.85, z: 0.35, ry: 0.18 },
    { x: 0.9, z: 0.1, ry: -0.2 },
    { x: 2.45, z: -0.55, ry: -0.3 },
  ],
  narrow: [
    { x: -1.3, z: -1.3, ry: 0.3 },
    { x: -0.5, z: 0.3, ry: 0.15 },
    { x: 0.6, z: -0.1, ry: -0.2 },
    { x: 1.35, z: -1.2, ry: -0.3 },
  ],
};

export function createBottles() {
  const group = new THREE.Group();
  const builders = [columnBottle, slabBottle, flaskBottle, shoulderBottle];
  const bottles = builders.map((build, i) => {
    const b = build();
    b.userData = {
      phase: i * 1.7,
      lean: 0,
      lift: 0,
      glow: 0,
      liquids: b.children.filter((c) => c.material && c.material.uniforms),
    };
    group.add(b);
    return b;
  });
  return { group, bottles };
}
