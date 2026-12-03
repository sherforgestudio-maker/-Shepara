# SHEPARA — Luxury Fragrances · Coming Soon

An immersive launch page for a luxury perfume house: a collection of perfume bottles hidden behind a
translucent champagne curtain. As the visitor scrolls, the fabric draws apart in two layers, golden
light passes through it, and the bottles move from a blurred silhouette to a lit studio product shot.

Everything is generated in code. There are no photos, so no stock or other brands' bottles.

## Structure

```
├── index.html               page, text, SEO tags, import map, inline favicon
├── style.css                typography, overlays, scroll-linked text, CSS fallback curtain
├── _headers                 Cloudflare Pages headers (security + caching)
├── js/
│   ├── main.js              entry: scroll progress, pointer, main loop, fallbacks
│   ├── scene.js             Three.js stage: studio, camera, lights, curtain, render passes
│   ├── bottles.js           4 original procedural bottle designs + materials
│   ├── shaders.js           GLSL: curtain, liquid, mist, particles, backdrop, floor
│   └── cursor.js            golden cursor (desktop) and touch shimmer (mobile)
└── vendor/
    └── three.module.min.js  Three.js r160 (the only dependency, self-hosted)
```

## Technology choices

| Need | Choice | Why |
|---|---|---|
| Realistic glass, gold, reflections, cloth | **Three.js (WebGL)** | The one dependency that earns its place. Self-hosted, so no CDN at runtime. |
| Scroll choreography | ~40 lines in `main.js` | One progress value (0→1) with smoothing; GSAP/ScrollTrigger would add weight for no gain. |
| Smooth scrolling | Native scroll + smoothed animation values | Scrolling is never hijacked or locked (better on mobile and for accessibility). |
| Framework / build | None (ES modules + import map) | Single-screen experience; no React/Vite needed. Deploys as plain static files. |

## How the experience works

- **Curtain:** two fabric layers (heavy satin behind, sheer organza in front), each split into left/right
  panels. A vertex shader shapes the folds, which bunch up and deepen as each panel gathers. The two
  layers open at different speeds. A fragment shader shades the satin and shows the bottles *through*
  the fabric, blurred and bent by the folds (the scene is also rendered at 1/5 resolution and blurred),
  with a golden light band sweeping across. The fabric bulges softly under the cursor.
- **Bottles:** additive "glass" shells that pick up studio strip-light reflections, backlit liquids
  (amber, smoke, cognac, champagne) with a meniscus line, gold caps, and a mirrored reflection on a
  black floor. They float, turn slowly, and lean or brighten towards the cursor.
- **Scroll story:** hero text → curtain parts (0.10–0.80 of the scroll) → camera dollies in and the
  lighting rises → finale "The Collection · Coming Soon".
- **Atmosphere:** golden mist, dust and bokeh that drift and follow the scroll, light rays, film grain.
- **Intro:** loader → lighting rises from darkness → crescent → SHEPARA letter by letter → subtitle →
  Coming Soon → tagline.

## Performance & accessibility

- Pixel ratio capped (1.75 desktop / 1.5 mobile). It drops to 1 automatically if the device struggles.
- Mobile uses fewer particles and lighter curtain geometry, and no custom cursor (touch shimmer instead).
- `prefers-reduced-motion`: no ambient motion, no cursor effects; the scene only re-renders on scroll.
- No WebGL, JavaScript disabled, or a very old browser: a CSS curtain version is shown instead.
- About 190 KB of JS over the wire (Three.js ~170 KB compressed) plus Google Fonts.

## Tweaking

- Curtain colours/opacity: `LAYERS` in `js/scene.js`
- Scroll timing of the reveal: `openBack`, `openFront`, `reveal` in `update()` in `js/scene.js`
- Bottle positions: `LAYOUTS` in `js/bottles.js` · liquid colours: `LIQUIDS`
- Text and spacing: `style.css`

**Preview any moment of the scroll story** without scrolling: add `?p=` (0 to 1) to the URL,
e.g. `http://localhost:8000/?p=0.5`. Useful for screenshots.

---

## 1. Test locally

ES modules need a web server (double-clicking `index.html` will not load the 3D stage). From this folder:

```powershell
python -m http.server 8000
```

Open http://localhost:8000 and check:
- Desktop: cursor trail, the curtain bulging under the cursor, bottles leaning towards it, scroll reveal.
- Phone layout: DevTools → device toolbar (portrait), touch shimmer.
- Reduced motion: DevTools → Rendering → "Emulate CSS prefers-reduced-motion: reduce".
- Console: no errors.

## 2. Upload to GitHub

1. On github.com click **New repository**, name it (e.g. `shepara-coming-soon`), leave it empty, create it.
2. Install Git if needed (https://git-scm.com), then in this folder:

```powershell
git init
git add .
git commit -m "SHEPARA luxury fragrance coming soon experience"
git branch -M main
git remote add origin https://github.com/<your-username>/shepara-coming-soon.git
git push -u origin main
```

(If the repository already exists from the earlier version, just `git add .`, `git commit`, `git push`.)

## 3. Cloudflare Pages

Unchanged from the original setup:

- Framework preset: **None**
- Build command: *(leave empty)*
- Build output directory: `/`

Workers & Pages → Create → Pages → Connect to Git → select the repository → **Save and Deploy**.
Every push to `main` redeploys automatically. The `_headers` file is picked up by Pages automatically.

## 4. Custom domain

Pages project → **Custom domains** → **Set up a custom domain** → enter `yourdomain.com`
(and repeat for `www.yourdomain.com` if wanted).

## 5. DNS

**Domain not yet on Cloudflare:** Cloudflare dashboard → **Add a domain** → Free plan → review records →
change the nameservers at your registrar to the two Cloudflare nameservers → wait for **Active** →
then add the custom domain in step 4 (Cloudflare creates the records).

**Domain already on Cloudflare:** step 4 creates these automatically:

| Type  | Name  | Target                          | Proxy   |
|-------|-------|---------------------------------|---------|
| CNAME | `@`   | `<project>.pages.dev`           | Proxied |
| CNAME | `www` | `<project>.pages.dev`           | Proxied |

Remove old `A`/`AAAA`/`CNAME` records for `@`/`www` that point to a previous host.

## 6. HTTPS

The certificate is issued automatically once the custom domain shows **Active**. Then:
- **SSL/TLS → Overview:** Full (or Full (strict)).
- **SSL/TLS → Edge Certificates:** turn on **Always Use HTTPS**.

Check: `https://yourdomain.com` shows a valid padlock and `http://` redirects to `https://`.

## 7. Final live check

- [ ] Domain and `www` both load over HTTPS
- [ ] Curtain opens smoothly while scrolling; bottles are revealed at the end
- [ ] Cursor effects on desktop, touch shimmer on a real phone
- [ ] No console errors (DevTools → Console)
- [ ] Lighthouse (DevTools → Lighthouse) for performance / accessibility / SEO
- [ ] After a deploy, if you still see the old version: Ctrl+F5, or Cloudflare → Caching → Purge Everything
