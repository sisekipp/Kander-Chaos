/** Gemeinsamer Vertex-Shader-Kopf: Weltmatrix mit (Thin-)Instanzen. */
export const WORLD_MATRIX_GLSL = /* glsl */ `
#ifdef INSTANCES
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
#endif
uniform mat4 world;
mat4 kcWorld() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#ifdef THIN_INSTANCES
  w = world * w;
#endif
  return w;
#else
  return world;
#endif
}
`;
