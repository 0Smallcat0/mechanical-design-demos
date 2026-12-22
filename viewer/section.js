// Filled cut faces for a clipped solid, after three.js's own webgl_clipping_stencil example (MIT). For one plane at a
// time the solids are drawn into the stencil only, back faces counting up and front faces down; where the count is not
// zero the plane runs through metal, and a sheet lying on the plane is painted there.
import * as THREE from 'three';

let order = 1; // every count and its sheet get their own place in the drawing order
/** meshes: the closed solids to fill; sheets: [{plane, geometry}], each geometry a flat sheet already lying on its
 *  plane, added to `root`. Returns show(on). Two planes never share a count: they would open each other's sheet. */
export function fillCuts(root, meshes, sheets, color) {
  const parts = [];
  const fill = new THREE.MeshStandardMaterial({color, roughness: 0.8, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc});
  for (const {plane, geometry} of sheets) {
    for (const [side, op] of [
      [THREE.BackSide, THREE.IncrementWrapStencilOp],
      [THREE.FrontSide, THREE.DecrementWrapStencilOp],
    ]) {
      const counter = new THREE.MeshBasicMaterial({side, clippingPlanes: [plane], colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true});
      counter.stencilFail = counter.stencilZFail = counter.stencilZPass = op;
      for (const solid of meshes) {
        const twin = new THREE.Mesh(solid.geometry, counter);
        Object.defineProperty(twin, 'geometry', {get: () => solid.geometry}); // a solid may be rebuilt
        twin.renderOrder = order;
        solid.add(twin);
        parts.push(twin);
      }
    }
    const sheet = new THREE.Mesh(geometry, fill);
    sheet.renderOrder = order + 1;
    sheet.onAfterRender = (renderer) => renderer.clearStencil();
    root.add(sheet);
    parts.push(sheet);
    order += 2;
  }
  for (const p of parts) p.userData.noEdges = true;
  const show = (on) => {
    for (const p of parts) p.visible = on;
  };
  show(false);
  return show;
}
