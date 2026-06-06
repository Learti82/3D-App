# VISION OF FURY — Interactive 3D Wolf Eye

A full-screen, cinematic **3D wolf eye** built with vanilla JavaScript and
[Three.js](https://threejs.org/) (r158). It tracks your cursor (or a phone's
gyroscope), plays a fisheye-warped animated feed inside the iris, blinks with a
realistic three-phase animation on click, and reveals glowing red
**VISIONOFFURY** veins in the sclera when the eye looks upward — all floating in
a starfield with no hard edges. No frameworks, no build step, no external assets.

![vibe: dark · cinematic · supernatural](https://img.shields.io/badge/vibe-dark%20%C2%B7%20cinematic%20%C2%B7%20supernatural-8b0000)

---

## Quick start (local)

Because the page fetches shaders from `/shaders`, you need to serve it over HTTP
(opening `index.html` via `file://` will be blocked by the browser).

```bash
# any static server works — pick one:
npx serve .
# or
python3 -m http.server 8000
```

Then open the printed URL (e.g. `http://localhost:8000`).

---

## Deploy to Vercel

It's a static site — three steps:

```bash
# 1. clone / cd into the project
git clone <your-repo-url> && cd 3D-App

# 2. deploy
vercel deploy --prod

# 3. done — Vercel serves index.html, main.js, /shaders and /textures as-is.
```

No `vercel.json` or build command is required. (You can also drag-and-drop the
folder into the Vercel dashboard.)

---

## API reference

Everything is exposed on the global `window.wolfEye` object once the scene
boots. Try these from the browser console:

### `window.wolfEye.blink()` → `Promise<void>`

Triggers the three-phase blink (close 120 ms → hold 60 ms → open 180 ms). The
returned Promise resolves when the eye is **fully open again**. Re-triggering
while a blink is in progress is ignored (returns the in-flight Promise).

```js
await window.wolfEye.blink();
console.log('eye is open again');

// blink twice in a row
await window.wolfEye.blink();
await window.wolfEye.blink();
```

### `window.wolfEye.swapVideo(url: string)` → `void`

Replaces the procedural iris animation with a real looping video. Perfect for
page transitions. The video is muted, looping, inline, and CORS-enabled.

```js
window.wolfEye.swapVideo('./textures/iris-loop.mp4');
window.wolfEye.swapVideo('https://cdn.example.com/eye.mp4');
```

### `window.wolfEye.setAutoRotate(enabled: boolean)` → `void`

Enables/disables the idle auto-drift (a slow sine-wave gaze). Auto-drift is on
by default and automatically turns off the moment the user moves the mouse or
grants gyroscope access.

```js
window.wolfEye.setAutoRotate(false); // hold still
window.wolfEye.setAutoRotate(true);  // resume drifting
```

---

## Controls

| Input            | Action                                          |
|------------------|-------------------------------------------------|
| Move mouse       | Eye rotates in 3D to follow the cursor          |
| Click            | Blink                                            |
| Move to top      | Reveal glowing **VISIONOFFURY** veins           |
| Tilt phone       | Gyroscope tracking (tap **Enable Motion** on iOS) |
| Idle / no gyro   | Slow automatic drift                            |

---

## Replacing the demo iris with a real video

The iris feed is a procedurally animated `<canvas>` so the project ships with
**zero asset dependencies**. To use a real video instead, either:

1. **At runtime** (recommended):
   ```js
   window.wolfEye.swapVideo('./textures/iris-loop.mp4');
   ```
   Call it once on load, or on each route change for a transition effect.

2. **Permanently in code:** open `main.js`, find the `videoTexture` setup, and
   replace the `THREE.CanvasTexture(iris.canvas)` with a `THREE.VideoTexture`
   pointed at your `<video>` element. The fisheye/barrel warp in
   `shaders/iris.frag` is applied to whatever texture you supply — no shader
   changes needed.

> The iris shader expects roughly square, center-focused content because the
> barrel distortion warps outward from the center.

---

## Texture slots

All textures are generated on a canvas at runtime, so nothing is required. To
upgrade with real art, see [`textures/README.md`](./textures/README.md):

| File         | Purpose                              |
|--------------|--------------------------------------|
| `iris.jpg`   | Iris detail / still fallback         |
| `fur.jpg`    | Eyelid + fur ring surface            |
| `sky.jpg`    | Equirectangular night-sky dome       |
| `veins.png`  | VISIONOFFURY reveal mask (white-on-black) |

---

## Project structure

```
.
├── index.html         # entry point — loads Three.js (importmap) + main.js
├── main.js            # all Three.js logic (scene, eye, interaction, API)
├── shaders/
│   ├── iris.vert      # iris vertex passthrough
│   ├── iris.frag      # fisheye/barrel warp + amber iris over the video feed
│   ├── sclera.vert    # sclera vertex (UV + normal + local position)
│   └── sclera.frag    # diffuse sclera + VISIONOFFURY vein reveal
├── textures/
│   └── README.md      # optional texture upgrade guide
└── README.md          # you are here
```

---

## How it works (the short version)

- **One group, one rotation.** Every eye part (sclera, iris, pupil, cornea,
  lids) is parented to a single `eyeGroup`. We lerp that group's rotation toward
  a mouse/gyro target each frame — the smoothing is what sells the "it's looking
  at you" feeling.
- **Fisheye iris.** `iris.frag` remaps UVs to center-origin, applies barrel
  distortion (`r * (1 + 2.2·r²)`), samples the video/canvas texture, vignettes
  the rim, and tints it amber.
- **Reveal on up-gaze.** When the group pitches past `-0.12 rad`, a
  `revealAmount` uniform fades in a planar-projected white-on-black text mask,
  which the sclera shader paints glowing red.
- **Soft edges.** A starfield sky dome surrounds the scene and a radial-gradient
  fade ring sits in front, dissolving the eye's silhouette into the night.
- **Performance.** Pixel ratio capped at 2, the iris canvas redraws every other
  frame, and there's no postprocessing — it stays light on mobile.

---

## License

Portfolio / demo piece — use it, learn from it, make it yours.
