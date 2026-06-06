// sclera.frag — shades the white of the eye with simple diffuse lighting and
// reveals the glowing red "VISIONOFFURY" veins when the eye looks upward.
//
// The vein texture is planar-projected from local XY position so the text always
// lands on the front-upper surface of the eyeball (the sphere's own UVs would
// otherwise smear the text across the seams).

precision highp float;

uniform vec3 scleraColor;   // base white tint
uniform vec3 veinColor;     // glowing red
uniform sampler2D veinTexture;
uniform float revealAmount;  // 0..1, driven by upward gaze
uniform vec3 lightDir;       // world/view space light direction
uniform float time;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vPos;

void main() {
  vec3 N = normalize(vNormal);

  // Simple diffuse + ambient lighting for a soft, fleshy sphere.
  float diff = clamp(dot(N, normalize(lightDir)), 0.0, 1.0);
  vec3 base = scleraColor * (0.55 + 0.55 * diff);

  // Faint natural pink veining toward the edges of the sclera.
  float edge = smoothstep(0.35, 0.95, length(vPos.xy));
  base = mix(base, base * vec3(1.0, 0.86, 0.86), edge * 0.5);

  // Planar projection of the decal onto the front hemisphere.
  // vPos is roughly in [-1.15, 1.15]; remap to [0,1] UV space.
  vec2 decalUV = vPos.xy * 0.62 + 0.5;
  float facing = smoothstep(0.15, 0.6, N.z); // only on the front-facing surface
  float inRange = step(0.0, decalUV.x) * step(decalUV.x, 1.0)
                * step(0.0, decalUV.y) * step(decalUV.y, 1.0);

  float vein = texture2D(veinTexture, decalUV).r * facing * inRange;

  // Animated glow pulse so the reveal feels alive.
  float pulse = 0.75 + 0.25 * sin(time * 3.0);
  float reveal = clamp(revealAmount, 0.0, 1.0) * vein * pulse;

  vec3 color = mix(base, veinColor, reveal);
  // Add an additive bloom-ish boost where the veins are hottest.
  color += veinColor * reveal * 0.6;

  gl_FragColor = vec4(color, 1.0);
}
