/* =========================================================
   GLSL shaders for the SHEPARA stage.
   Colors here are written directly in display (sRGB) space.
   ========================================================= */

/* Small value-noise + fbm helpers shared by several shaders */
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

/* ---------------------------------------------------------
   Backdrop: dark studio wall, warm glow behind the bottles
   and soft golden light rays falling from above.
   --------------------------------------------------------- */
export const backdropShader = {
  vertexShader: /* glsl */ `
    varying vec2 vPos;
    void main() {
      vPos = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uLight;
    uniform vec2 uGlowCenter;
    varying vec2 vPos;
    ${NOISE}
    void main() {
      vec3 col = vec3(0.031);

      // warm pool of light behind the bottles
      vec2 g = (vPos - uGlowCenter) * vec2(0.16, 0.26);
      float glow = exp(-dot(g, g) * 3.0);
      col += vec3(0.42, 0.29, 0.10) * glow * 0.6 * uLight;

      // light rays from a source above the scene
      vec2 r = vPos - vec2(0.0, 11.0);
      float ang = atan(r.x, -r.y);
      float dist = length(r);
      float streaks = fbm(vec2(ang * 7.0, uTime * 0.04));
      streaks = pow(streaks, 2.4) * 2.2;
      float cone = smoothstep(0.55, 0.0, abs(ang)) * smoothstep(20.0, 6.0, dist);
      col += vec3(0.85, 0.66, 0.30) * streaks * cone * 0.22 * uLight;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/* ---------------------------------------------------------
   Floor: polished black stone. Slightly transparent near the
   bottles so the mirrored bottles underneath read as reflections.
   --------------------------------------------------------- */
export const floorShader = {
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uLight;
    varying vec3 vWorld;
    void main() {
      float d = length(vWorld.xz * vec2(0.3, 0.55));
      vec3 col = vec3(0.03);
      col += vec3(0.30, 0.21, 0.08) * exp(-d * d * 2.2) * 0.35 * uLight;
      float alpha = mix(0.74, 1.0, smoothstep(0.35, 1.3, d));
      gl_FragColor = vec4(col, alpha);
    }
  `,
};

/* ---------------------------------------------------------
   Liquid: backlit perfume. Brighter where light passes straight
   through, deeper towards the edges.
   --------------------------------------------------------- */
export const liquidShader = {
  vertexShader: /* glsl */ `
    uniform vec3 uMin;
    uniform vec3 uMax;
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vH;   // 0 bottom .. 1 surface
    varying float vX;   // -1 .. 1 across the bottle
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = -mv.xyz;
      vH = (position.y - uMin.y) / (uMax.y - uMin.y);
      vX = (position.x - (uMin.x + uMax.x) * 0.5) / ((uMax.x - uMin.x) * 0.5);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uDeep;
    uniform vec3 uBright;
    uniform float uGlow;
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vH;
    varying float vX;
    void main() {
      float facing = clamp(abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0);
      float centre = 1.0 - abs(vX);

      // deeper colour at the edges, luminous in the middle (light passing through)
      vec3 col = mix(uDeep, uBright, pow(facing, 1.3) * (0.45 + 0.55 * centre));

      // warm backlight glowing up from the base
      float glow = exp(-vX * vX * 2.2) * smoothstep(1.05, 0.0, vH);
      col += uBright * glow * 0.45;

      // refraction darkens the sides of the liquid
      col *= mix(0.4, 1.0, smoothstep(1.0, 0.65, abs(vX)));

      // fine bright meniscus line at the surface
      col += uBright * smoothstep(0.955, 0.995, vH) * 0.7;

      col *= 0.3 + 0.8 * uGlow;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/* ---------------------------------------------------------
   Mist: slow flowing golden fragrance haze (additive).
   --------------------------------------------------------- */
export const mistShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uOpacity;
    uniform float uScroll;
    uniform float uSeed;
    uniform vec3 uColor;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 p = vUv * vec2(3.2, 1.7) + uSeed;
      float n = fbm(p + vec2(uTime * 0.018, -uTime * 0.03 + uScroll * 1.5));
      n += 0.5 * fbm(p * 2.1 - vec2(uTime * 0.025, uTime * 0.012));
      float m = smoothstep(0.45, 1.15, n) * 0.22;
      float edge = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.6, vUv.y)
                 * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
      gl_FragColor = vec4(uColor * m * edge * uOpacity, 1.0);
    }
  `,
};

/* ---------------------------------------------------------
   Particles: golden dust and soft bokeh that drift upwards
   and follow the scroll.
   --------------------------------------------------------- */
export const particleShader = {
  vertexShader: /* glsl */ `
    uniform float uTime;
    uniform float uScroll;
    uniform float uPixelRatio;
    uniform vec2 uRangeY;
    attribute float aSize;
    attribute float aPhase;
    varying float vAlpha;
    varying float vBokeh;
    void main() {
      vec3 p = position;
      float span = uRangeY.y - uRangeY.x;
      p.y = uRangeY.x + mod(p.y - uRangeY.x + uTime * (0.04 + aPhase * 0.05) + uScroll * 2.5, span);
      p.x += sin(uTime * 0.25 + aPhase * 6.28) * 0.2;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * uPixelRatio * (12.0 / -mv.z);
      vBokeh = step(6.0, aSize);
      vAlpha = 0.55 + 0.45 * sin(uTime * (0.6 + aPhase) + aPhase * 40.0);
      vAlpha *= smoothstep(uRangeY.x, uRangeY.x + 1.0, p.y) * smoothstep(uRangeY.y, uRangeY.y - 1.5, p.y);
      vAlpha *= mix(1.0, 0.18, vBokeh);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uOpacity;
    varying float vAlpha;
    varying float vBokeh;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float dust = pow(smoothstep(0.5, 0.0, d), 2.0);
      float bokeh = smoothstep(0.5, 0.42, d) * (0.6 + 0.4 * smoothstep(0.2, 0.48, d));
      float a = mix(dust, bokeh, vBokeh) * vAlpha * uOpacity;
      gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * a, 1.0);
    }
  `,
};

/* ---------------------------------------------------------
   Curtain: translucent champagne fabric.
   Vertex: folds that bunch up as the panel is drawn open,
           wind, and a soft bulge under the cursor.
   Fragment: satin shading + the bottles seen (blurred and
             refracted) through the fabric + a golden light sweep.
   --------------------------------------------------------- */
export const curtainShader = {
  vertexShader: /* glsl */ `
    uniform float uOpen;
    uniform float uTime;
    uniform float uSide;      // -1 left panel, 1 right panel
    uniform float uHalfW;     // half the visible width at the curtain plane
    uniform float uHeight;
    uniform float uFolds;
    uniform float uDepth;
    uniform float uPhase;
    uniform vec2 uMouse;      // cursor position on the curtain plane (local)
    uniform float uMouseStrength;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying float vT;
    varying float vX;
    varying float vFold;

    const float PI = 3.14159265;

    void main() {
      vUv = uv;
      float t = uSide < 0.0 ? uv.x : 1.0 - uv.x;   // 0 = outer edge (rail end), 1 = inner edge
      vT = t;
      float y = position.y * uHeight;

      // the top of the curtain opens a little earlier -> elegant draped curve
      float open = clamp(uOpen * (1.0 + 0.16 * (uv.y - 0.4)), 0.0, 1.0);
      float gather = 1.0 - open * 0.9;

      float xOuter = uSide * (uHalfW + 0.3);
      float xInner = -uSide * 0.12;
      float span = xInner - xOuter;
      float x = xOuter + span * t * gather;

      // folds live in fabric space, so they compress and deepen as it gathers
      float k = uFolds * 2.0 * PI;
      float w = t * k + uPhase + sin(y * 0.32 + uPhase) * 0.7;
      float amp = uDepth * (0.5 + open * 1.7);
      float wind = sin(uTime * 0.55 + y * 0.9 + t * 5.0 + uPhase) * 0.035
                 + sin(uTime * 0.31 - y * 0.5 + t * 9.0) * 0.02;
      float z = sin(w) * amp + wind * (0.5 + t);

      vec2 md = vec2(x, y) - uMouse;
      z -= exp(-dot(md, md) * 1.4) * 0.25 * uMouseStrength;

      float slope = clamp(cos(w) * amp * k / (span * gather), -6.0, 6.0);
      vNormal = normalize(vec3(-slope, 0.0, 1.0));
      vFold = sin(w);
      vX = x;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, z, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uScene;
    uniform vec2 uResolution;   // drawing buffer size in pixels
    uniform vec2 uTexel;        // 1 / size of the blurred scene texture
    uniform vec3 uDark;
    uniform vec3 uLight;
    uniform vec3 uSheen;
    uniform float uSheer;       // how much of the scene shows through
    uniform float uAlpha;
    uniform float uSweep;       // x position of the golden light band
    uniform float uIntensity;   // overall lighting (intro fade-in)
    varying vec2 vUv;
    varying vec3 vNormal;
    varying float vT;
    varying float vX;
    varying float vFold;

    // soft blur: centre + two rings of 6 samples on the low-res scene texture
    vec3 sceneBehind(vec2 uv) {
      vec3 c = texture2D(uScene, uv).rgb;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472;
        vec2 d = vec2(cos(a), sin(a)) * uTexel;
        c += texture2D(uScene, uv + d * 2.2).rgb;
        c += texture2D(uScene, uv + vec2(d.y, -d.x) * 5.0).rgb;
      }
      c /= 13.0;
      return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));   // linear -> display
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 L = normalize(vec3(-0.45, 0.35, 0.8));
      float diff = clamp(dot(n, L) * 0.6 + 0.4, 0.0, 1.0);    // soft wrap lighting
      float facing = n.z;
      float sheen = pow(1.0 - facing, 2.5);
      float spec = pow(clamp(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 28.0);

      vec3 silk = mix(uDark, uLight, diff * diff);
      silk += uSheen * (sheen * 0.25 + spec * 0.4);              // satin highlights along the folds
      silk *= 0.68 + 0.32 * (0.5 + 0.5 * vFold);

      // the scene behind, softened and bent by the folds
      vec2 suv = gl_FragCoord.xy / uResolution + n.xy * 0.03;
      vec3 behind = sceneBehind(suv) * vec3(1.18, 0.98, 0.72);
      vec3 col = mix(silk, silk * 0.45 + behind * (0.9 + 0.5 * facing), uSheer);

      // golden light passing through the fabric
      float band = exp(-pow((vX - uSweep) * 0.75, 2.0));
      col += uSheen * band * (0.12 + 0.2 * facing);

      // fine gold hem along the inner edge
      float hem = smoothstep(0.986, 0.996, vT);
      col = mix(col, vec3(0.86, 0.71, 0.36) * (0.55 + 0.7 * diff), hem);

      // darker towards top and bottom for a mysterious frame
      col *= mix(0.45, 1.0, smoothstep(0.0, 0.4, vUv.y)) * mix(0.55, 1.0, smoothstep(1.0, 0.72, vUv.y));
      col *= uIntensity;

      gl_FragColor = vec4(col, uAlpha);
    }
  `,
};
