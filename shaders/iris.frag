// iris.frag — fisheye (barrel) warp of a video/canvas texture inside the iris.
// Samples videoTexture through a lens distortion, applies a circular vignette,
// and mixes the result with a deep amber iris tint so it reads as living tissue.

precision highp float;

uniform sampler2D videoTexture;
uniform float time;

varying vec2 vUv;

void main() {
  // 1-2. Remap UV to a center-origin coordinate system.
  vec2 centered = vUv - 0.5;

  // 3. Distance from the iris center.
  float r = length(centered);

  // 4. Barrel (fisheye) distortion — pushes the image outward toward the rim,
  //    mimicking the way a real cornea bulges the iris image.
  float distortedR = r * (1.0 + 2.2 * r * r);

  // 5. Remap the distorted radius back into UV space.
  vec2 distortedUV = centered * (distortedR / max(r, 0.001)) + 0.5;

  // 6. Clamp + sample the video/canvas texture.
  vec3 video = texture2D(videoTexture, clamp(distortedUV, 0.0, 1.0)).rgb;

  // 7. Circular vignette so the disc fades cleanly into the pupil/sclera.
  float vignette = 1.0 - smoothstep(0.45, 0.5, r);

  // 8. Mix toward a deep amber iris color, using the video as a luminous overlay.
  vec3 amber = vec3(0.55, 0.28, 0.05);
  vec3 color = mix(amber, video, 0.7);

  // Radial fiber shading — darker toward the rim, brighter near the pupil.
  float fibers = 0.85 + 0.15 * sin(atan(centered.y, centered.x) * 40.0 + r * 18.0);
  color *= fibers;
  color *= mix(1.15, 0.55, smoothstep(0.0, 0.5, r)); // brighten the inner ring

  gl_FragColor = vec4(color * vignette, vignette);
}
