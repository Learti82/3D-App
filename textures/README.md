# Texture Slots

The demo runs **with zero external image files** — every texture (iris, sky,
fade ring, vein text) is generated procedurally on a `<canvas>` at runtime.

If you want to upgrade to real, higher-fidelity art, drop these files into this
folder and wire them up in `main.js` (search for the matching `create*` helper
and replace the `CanvasTexture` with a `THREE.TextureLoader().load('./textures/<file>')`).

| File         | Used for                          | Replaces helper        | Notes |
|--------------|-----------------------------------|------------------------|-------|
| `iris.jpg`   | Iris detail / fallback still      | `createIrisCanvas()`   | Square (e.g. 1024×1024). Becomes the `videoTexture` uniform if you don't use a real video. |
| `fur.jpg`    | Eyelid / fur ring surface         | eyelid `lidMat` map    | Tileable dark fur. Assign as `lidMat.map`. |
| `sky.jpg`    | Night-sky dome                    | `createSkyTexture()`   | 2:1 equirectangular starfield, mapped onto the BackSide sphere. |
| `veins.png`  | VISIONOFFURY reveal mask          | `createVeinTexture()`  | **White marks on transparent/black.** The shader reads the red channel as the reveal mask. |

## Tips

- Keep `iris.jpg` square and centered — the fisheye shader warps from the center
  outward, so off-center art will look lopsided.
- `veins.png` is a **mask**, not final color. Whatever is white shows up glowing
  red; everything black stays sclera-white. The glow color is set by the
  `veinColor` uniform in `main.js`.
- For a real moving iris, skip `iris.jpg` entirely and call
  `window.wolfEye.swapVideo('./textures/iris-loop.mp4')`.
