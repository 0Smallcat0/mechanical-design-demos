// The 3D view all three pages share: one renderer that draws straight to the card's canvas, a long lens, one shadow
// light, and thin feature edges as on a drawing. A camera pose is {x, y, z, az, el, w, h, px, py}: the point looked at,
// the direction in degrees, the width and height that must stay in view there, and the pixels kept free beside and
// above it for labels; the distance follows from the canvas shape, so the same view fills a wide card and a phone.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const RAD = Math.PI / 180;
const FOV = 22;

/** size: the scene's length scale (a model about `size` across); floorY: height of the floor; world units are free */
export function createStage(canvas, {size, floorY, floorSize = size * 12, shadowArea = size, shadow = 0.2}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(FOV, 1, size * 0.05, size * 60);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -shadowArea, right: shadowArea, top: shadowArea, bottom: -shadowArea, near: size * 0.1, far: size * 9});
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = size * 0.0008;
  scene.add(sun, sun.target, new THREE.HemisphereLight('#ffffff', '#cfd2d8', 0.55));
  // the studio turns with the view, as if the part stood on a turntable: light from above the viewer's left shoulder
  const light = (c) => {
    const a = (c.az - 38) * RAD;
    sun.target.position.set(c.x, c.y, c.z);
    sun.position.set(c.x + size * 2.4 * Math.sin(a), c.y + size * 2.9, c.z + size * 2.4 * Math.cos(a));
    scene.environmentRotation.y = c.az * RAD;
  };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), new THREE.ShadowMaterial({color: '#39404a', opacity: shadow}));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);

  let W = 1;
  let H = 1;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const resize = (w, h) => {
    W = Math.max(1, w);
    H = Math.max(1, h);
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };

  const setCamera = (c) => {
    const half = Math.tan((FOV / 2) * RAD);
    const tall = c.h / Math.max(0.3, 1 - (2 * c.py) / H);
    const wide = c.w / Math.max(0.3, 1 - (2 * c.px) / W);
    const d = Math.max(tall, wide / camera.aspect) / (2 * half);
    const flat = Math.cos(c.el * RAD) * d;
    camera.position.set(c.x + flat * Math.sin(c.az * RAD), c.y + d * Math.sin(c.el * RAD), c.z + flat * Math.cos(c.az * RAD));
    camera.lookAt(c.x, c.y, c.z);
    camera.updateMatrixWorld();
    light(c);
  };

  // canvas position of a world point, or null behind the lens
  const p = new THREE.Vector3();
  const project = (x, y, z) => {
    p.set(x, y, z).project(camera);
    return p.z > 1 ? null : [(p.x * 0.5 + 0.5) * W, (0.5 - p.y * 0.5) * H];
  };

  // a slow graphics card gets fewer pixels on a dense screen: 40 frames in a row over 45 ms drop the ratio one step
  let slow = 0;
  const render = (ms) => {
    renderer.render(scene, camera);
    slow = ms > 45 ? slow + 1 : 0;
    if (slow > 40 && ratio > 1) {
      slow = 0;
      ratio = Math.max(1, ratio * 0.75);
      resize(W, H);
    }
  };

  return {
    renderer,
    scene,
    camera,
    resize,
    setCamera,
    project,
    render,
    get size() {
      return [W, H];
    },
    get ratio() {
      return ratio;
    },
  };
}

/** Draw the feature edges (creases over `angle` degrees) of every plain mesh under root. pick(mesh) returns a line
 *  material, or null to leave the mesh without. The lines are children of their mesh, so they move and hide with it. */
export function addEdges(root, pick, angle = 28) {
  const cache = new Map();
  const todo = [];
  root.traverse((m) => m.isMesh && !m.isInstancedMesh && !m.userData.noEdges && todo.push(m));
  for (const m of todo) {
    const mat = pick(m);
    if (!mat) continue;
    if (!cache.has(m.geometry)) cache.set(m.geometry, new THREE.EdgesGeometry(m.geometry, angle));
    const lines = new THREE.LineSegments(cache.get(m.geometry), mat);
    lines.userData.edges = true;
    m.add(lines);
    // push the faces back a hair so their own edges are not lost in them
    Object.assign(m.material, {polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1});
  }
}
export const lineMaterial = (color, opacity) => new THREE.LineBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: false});
