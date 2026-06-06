// sclera.vert — passes UVs, view-space normal and local position to the fragment
// shader. The local position is used to planar-project the VISIONOFFURY decal
// onto the front of the eyeball regardless of the sphere's native UV seams.

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vPos;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
