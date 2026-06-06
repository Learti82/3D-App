// iris.vert — passthrough vertex shader for the iris disc.
// Passes UV coordinates to the fragment shader for fisheye sampling.

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
