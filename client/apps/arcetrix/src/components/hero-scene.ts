// Three.js hero scene. Positions and sizes come from hero-layout.ts; real models and the
// studio HDRI are listed in ASSETS there (credits: public/models/CREDITS.md).
// Design notes: context/hero-design.md.
import {
  BoxGeometry,
  Box3,
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  HemisphereLight,
  InstancedMesh,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  QuadraticBezierCurve3,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Texture,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type WebGLRenderTarget,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  ASSETS, BOTTLE_HEIGHT, BOTTLES, CHANNELS, CORE, COUNTER, FLOOR_RINGS, ISO_SCALE, LABELS, PAD,
  PARCEL_SIZE, REGISTER, TONES, VIEW, trackControlPoints, type Channel, type LabelId, type Vec3,
} from "./hero-layout";

const INBOUND_PER_TRACK = 2;
const OUTBOUND_PER_TRACK = 2;
const START_TIME = 1.6; // first frame shows parcels mid-track (also the reduced-motion frame)

const v = (p: Vec3) => new Vector3(p[0], p[1], p[2]);
const fract = (x: number) => x - Math.floor(x);
const ease = (edge0: number, edge1: number, x: number) => MathUtils.smoothstep(x, edge0, edge1);

async function loadAssets() {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [environment, register, bottles, parcel] = await Promise.all([
    new HDRLoader().loadAsync(ASSETS.environment),
    gltf.loadAsync(ASSETS.register),
    gltf.loadAsync(ASSETS.bottles),
    gltf.loadAsync(ASSETS.parcel),
  ]);
  return { environment, register: register.scene, bottles: bottles.scene, parcel: parcel.scene };
}

function createReflections(renderer: WebGLRenderer, equirect: DataTexture) {
  const pmrem = new PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(equirect);
  } finally {
    pmrem.dispose();
  }
}

/** Scale an object so its height (or longest side) is `size`, centred on x/z, base at y = 0. */
function fit(object: Object3D, size: number, by: "height" | "longest" = "height") {
  object.updateMatrixWorld(true);
  const box = new Box3().setFromObject(object);
  const extent = box.getSize(new Vector3());
  object.scale.multiplyScalar(size / (by === "height" ? extent.y : Math.max(extent.x, extent.y, extent.z)));
  object.updateMatrixWorld(true);
  box.setFromObject(object);
  object.position.x -= (box.min.x + box.max.x) / 2;
  object.position.z -= (box.min.z + box.max.z) / 2;
  object.position.y -= box.min.y;
}

function shadowsOn(object: Object3D) {
  object.traverse(child => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/** Soft radial blob texture for contact shadows under objects. */
function createContactTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(8,9,14,0.55)");
  gradient.addColorStop(0.45, "rgba(8,9,14,0.25)");
  gradient.addColorStop(1, "rgba(8,9,14,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function mountHeroScene(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
  labels: Partial<Record<LabelId, HTMLElement | null>>,
  onReady: (ready: boolean) => void,
) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T) => (disposables.push(item), item);

  const scene = new Scene();
  let equirect: DataTexture | null = null;
  let reflections: WebGLRenderTarget | null = null;
  scene.environmentIntensity = 0.85;

  // True isometric camera framed to VIEW, so it matches the fallback drawing.
  const k = ISO_SCALE;
  const camera = new OrthographicCamera(
    VIEW.minX * k, (VIEW.minX + VIEW.width) * k, -VIEW.minY * k, -(VIEW.minY + VIEW.height) * k, 0.1, 100,
  );
  camera.position.set(20, 20, 20);
  camera.lookAt(0, 0, 0);

  // Key light for shape and soft shadows; the HDRI does fill and reflections.
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.position.set(-5, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new HemisphereLight(0xffffff, 0xd5d9e3, 0.35));

  const world = new Group();
  scene.add(world);

  // Satin anodised ink for Core; paper surfaces with a light clear lacquer.
  const ink = keep(new MeshPhysicalMaterial({
    color: TONES.core, roughness: 0.4, metalness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.25,
  }));
  const paper = keep(new MeshPhysicalMaterial({ color: TONES.paper, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5 }));
  const screen = keep(new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const bezel = keep(new MeshPhysicalMaterial({ color: "#d9dbe1", roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
  const padMaterial = keep(new MeshStandardMaterial({ color: TONES.pad, roughness: 0.92 }));
  const orange = keep(new MeshPhysicalMaterial({ color: TONES.accent, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3 }));
  const seam = keep(new MeshStandardMaterial({ color: TONES.accent, emissive: TONES.accent, emissiveIntensity: 0.9, roughness: 0.6 }));
  const updateMaterial = keep(new MeshPhysicalMaterial({ color: TONES.line, roughness: 0.3, clearcoat: 1 }));

  function add(geometry: BufferGeometry, material: Material, position: Vec3, parent: Object3D = world, shadow = true) {
    keep(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Floor: soft shadows and two faint survey rings.
  const floor = add(new PlaneGeometry(40, 40), keep(new ShadowMaterial({ opacity: 0.35 })), [0, 0, 0], world, false);
  floor.rotation.x = -Math.PI / 2;
  const ringMaterial = keep(new MeshBasicMaterial({ color: TONES.line, transparent: true, opacity: 0.14 }));
  for (const radius of FLOOR_RINGS) {
    const ring = add(new RingGeometry(radius - 0.014, radius + 0.014, 160), ringMaterial, [0, 0.002, 0], world, false);
    ring.rotation.x = -Math.PI / 2;
  }

  // Contact shadows: soft dark blobs that ground objects where the shadow map is too sharp.
  const contactMaterial = keep(new MeshBasicMaterial({
    map: keep(createContactTexture()), transparent: true, depthWrite: false, toneMapped: false,
  }));
  function contact(x: number, z: number, width: number, depth: number, y = 0.004) {
    const blob = add(new PlaneGeometry(width, depth), contactMaterial, [x, y, z], world, false);
    blob.rotation.x = -Math.PI / 2;
    blob.renderOrder = -1;
  }

  // Arcetrix Core: dark stacked slabs with glowing seams (hand-built, the brand object).
  const pitch = CORE.slab + CORE.gap;
  contact(0, 0, CORE.size * 1.7, CORE.size * 1.7);
  for (let i = 0; i < CORE.layers; i++) {
    add(new RoundedBoxGeometry(CORE.size, CORE.slab, CORE.size, 4, 0.06), ink, [0, i * pitch + CORE.slab / 2, 0]);
    if (i < CORE.layers - 1) {
      add(new BoxGeometry(CORE.size - 0.14, CORE.gap, CORE.size - 0.14), seam, [0, i * pitch + CORE.slab + CORE.gap / 2, 0], world, false);
    }
  }

  // Channel pads and tracks.
  const curves = new Map<Channel["id"], QuadraticBezierCurve3>();
  const trackMaterial = keep(new MeshStandardMaterial({ color: TONES.track, roughness: 0.55 }));
  for (const channel of CHANNELS) {
    add(new CylinderGeometry(PAD.radius, PAD.radius, PAD.height, 64), padMaterial, [channel.position[0], PAD.height / 2, channel.position[2]], world, false);
    const [a, b, c] = trackControlPoints(channel);
    const curve = new QuadraticBezierCurve3(v(a), v(b), v(c));
    curves.set(channel.id, curve);
    add(new TubeGeometry(curve, 72, 0.028, 8, false), trackMaterial, [0, 0, 0], world, false);
  }

  const at = (id: Channel["id"]) => CHANNELS.find(c => c.id === id)!.position;

  // Your website: a floating browser window facing the viewer (hand-built, the client's brand).
  const site = new Group();
  const [wx, , wz] = at("website");
  site.position.set(wx, PAD.height, wz);
  site.rotation.y = Math.PI / 4;
  world.add(site);
  contact(wx, wz, 2, 2, PAD.height + 0.004);
  add(new RoundedBoxGeometry(2.6, 1.8, 0.1, 3, 0.04), bezel, [0, 1.55, 0], site, false); // the contact blob grounds it; a thin-panel shadow reads as a hard line
  add(new RoundedBoxGeometry(2.5, 1.5, 0.02, 2, 0.008), screen, [0, 1.48, 0.052], site, false);
  add(new BoxGeometry(2.48, 0.2, 0.02), ink, [0, 2.28, 0.06], site, false);
  add(new BoxGeometry(1.05, 0.62, 0.02), orange, [-0.6, 1.72, 0.065], site, false);
  for (let i = 0; i < 3; i++) add(new BoxGeometry(0.9, 0.06, 0.02), ink, [0.62, 1.92 - i * 0.18, 0.065], site, false);
  for (let i = 0; i < 3; i++) add(new BoxGeometry(0.66, 0.34, 0.02), padMaterial, [-0.82 + i * 0.82, 1.03, 0.065], site, false);

  // Shop POS: a counter (hand-built) with the cash register model on it.
  const shop = new Group();
  const [px, , pz] = at("pos");
  shop.position.set(px, PAD.height, pz);
  world.add(shop);
  contact(px, pz, COUNTER.width * 1.5, COUNTER.depth * 1.8, PAD.height + 0.004);
  add(new RoundedBoxGeometry(COUNTER.width, COUNTER.height, COUNTER.depth, 3, 0.05), paper, [0, COUNTER.height / 2, 0], shop);
  add(new RoundedBoxGeometry(COUNTER.width + 0.04, 0.06, COUNTER.depth + 0.04, 2, 0.02), ink, [0, COUNTER.height, 0], shop);
  const till = new Group();
  till.position.set(REGISTER.offset[0], COUNTER.height + 0.03, REGISTER.offset[1]);
  till.rotation.y = REGISTER.turn;
  shop.add(till);

  // DrinksHarbour: a cluster of real bottles.
  const [mx, , mz] = at("marketplace");
  const cellar = new Group();
  cellar.position.set(mx, PAD.height, mz);
  world.add(cellar);
  contact(mx, mz, 2.3, 2.3, PAD.height + 0.004);

  // Moving parcels: orange order boxes travel in, ink stock-update dots travel out.
  const orders: Group[] = [];
  const updates = new InstancedMesh(keep(new SphereGeometry(0.09, 20, 14)), updateMaterial, CHANNELS.length * OUTBOUND_PER_TRACK);
  updates.castShadow = true;
  world.add(updates);

  const anchors = LABELS.map(label => ({ label, point: v(label.anchor) }));
  const projected = new Vector3();
  const dummy = new Object3D();
  const lastInbound = new Float32Array(CHANNELS.length * INBOUND_PER_TRACK).fill(-1);

  let paused = false;
  let visible = true;
  let lost = false;
  let loaded = false;
  let disposed = false;
  let lastFrame = 0;
  let elapsed = START_TIME;
  let pulse = 0;
  let pointerX = 0;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function placeModels(assets: Awaited<ReturnType<typeof loadAssets>>) {
    equirect = assets.environment;
    equirect.mapping = EquirectangularReflectionMapping;
    reflections = createReflections(renderer, equirect);
    scene.environment = reflections.texture;

    // Cash register.
    fit(assets.register, REGISTER.height);
    shadowsOn(assets.register);
    till.add(assets.register);

    // Bottles: one shared scale from the tallest, each centred on its own offset.
    const picked = BOTTLES.map(spec => {
      const node = assets.bottles.getObjectByName(spec.node);
      if (!node) throw new Error(`Missing bottle ${spec.node}`);
      node.position.set(0, 0, 0);
      return { spec, node };
    });
    const tallest = Math.max(...picked.map(({ node }) => new Box3().setFromObject(node).getSize(new Vector3()).y));
    for (const { spec, node } of picked) {
      node.removeFromParent();
      node.scale.multiplyScalar(BOTTLE_HEIGHT / tallest); // keeps the quantization scale on the node
      const holder = new Group();
      holder.add(node);
      node.updateMatrixWorld(true);
      const box = new Box3().setFromObject(node);
      node.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      holder.position.set(spec.offset[0], 0, spec.offset[1]);
      holder.rotation.y = spec.offset[0] * 2; // vary label angles
      shadowsOn(holder);
      cellar.add(holder);
    }
    // Physical glass: give the transmissive materials real thickness and a glass IOR.
    cellar.traverse(child => {
      if (!(child instanceof Mesh)) return;
      const material = child.material as MeshPhysicalMaterial;
      if (material.isMeshPhysicalMaterial && material.transmission > 0) {
        material.ior = 1.5;
        material.thickness = 0.18;
        material.roughness = Math.min(material.roughness, 0.08);
        material.specularIntensity = 1;
        child.castShadow = false; // glass throws a light shadow; the contact blob covers it
      }
    });

    // Order parcels: real cardboard boxes in a plain cardboard tone (red is kept for the seams).
    fit(assets.parcel, PARCEL_SIZE, "longest");
    assets.parcel.traverse(child => {
      if (child instanceof Mesh) {
        const material = (child.material as MeshStandardMaterial).clone();
        material.color.set("#d6b48e");
        child.material = keep(material);
        child.castShadow = true;
      }
    });
    for (let i = 0; i < CHANNELS.length * INBOUND_PER_TRACK; i++) {
      const parcel = new Group();
      parcel.add(i === 0 ? assets.parcel : assets.parcel.clone());
      orders.push(parcel);
      world.add(parcel);
    }
    loaded = true;
  }

  function placeDot(index: number, point: Vector3, height: number, scale: number) {
    dummy.position.set(point.x, height, point.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(Math.max(scale, 0.0001));
    dummy.updateMatrix();
    updates.setMatrixAt(index, dummy.matrix);
  }

  function update(dt: number) {
    elapsed += dt;
    CHANNELS.forEach((channel, c) => {
      const curve = curves.get(channel.id)!;
      for (let n = 0; n < INBOUND_PER_TRACK; n++) {
        const index = c * INBOUND_PER_TRACK + n;
        const t = fract(elapsed * 0.14 + c * 0.31 + n / INBOUND_PER_TRACK);
        if (dt > 0 && lastInbound[index] > t) pulse = 1; // wrapped: an order reached Core
        lastInbound[index] = t;
        const parcel = orders[index];
        if (!parcel) continue;
        const fade = ease(0, 0.08, t) * (1 - ease(0.9, 1, t));
        const point = curve.getPoint(1 - t);
        parcel.position.set(point.x, 0.04 + Math.sin(Math.PI * t) * 0.12, point.z);
        parcel.rotation.y = t * Math.PI;
        parcel.scale.setScalar(Math.max(fade, 0.0001));
      }
      for (let n = 0; n < OUTBOUND_PER_TRACK; n++) {
        const t = fract(elapsed * 0.2 + c * 0.17 + n / OUTBOUND_PER_TRACK + 0.25);
        const fade = ease(0, 0.08, t) * (1 - ease(0.88, 1, t));
        placeDot(c * OUTBOUND_PER_TRACK + n, curve.getPoint(t), 0.14, fade);
      }
    });
    updates.instanceMatrix.needsUpdate = true;

    pulse = Math.max(0, pulse - dt * 1.4);
    seam.emissiveIntensity = 0.9 + pulse * 1.6;
    world.rotation.y = dt
      ? MathUtils.damp(world.rotation.y, Math.sin(elapsed * 0.22) * 0.05 + pointerX, 3, dt)
      : world.rotation.y;
  }

  function placeLabels() {
    world.updateMatrixWorld();
    for (const { label, point } of anchors) {
      const element = labels[label.id];
      if (!element) continue;
      projected.copy(point).applyMatrix4(world.matrixWorld).project(camera);
      element.style.left = `${((projected.x + 1) / 2) * 100}%`;
      element.style.top = `${((1 - projected.y) / 2) * 100}%`;
    }
  }

  function render() {
    if (lost || !loaded) return;
    placeLabels();
    renderer.render(scene, camera);
  }

  function frame(time: number) {
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 0;
    lastFrame = time;
    update(dt);
    render();
  }

  function updateAnimation() {
    lastFrame = 0;
    const running = loaded && !paused && !motion.matches && visible && !document.hidden && !lost;
    renderer.setAnimationLoop(running ? frame : null);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height || lost) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    render();
  }

  function point(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    const bounds = stage.getBoundingClientRect();
    pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.3;
  }

  function resetPointer() {
    pointerX = 0;
  }

  function loseContext(event: Event) {
    event.preventDefault();
    lost = true;
    updateAnimation();
    onReady(false);
  }

  function restoreContext() {
    if (equirect) {
      reflections?.dispose();
      reflections = createReflections(renderer, equirect);
      scene.environment = reflections.texture;
    }
    lost = false;
    resize();
    updateAnimation();
    if (loaded) onReady(true);
  }

  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateAnimation();
  });
  visibilityObserver.observe(stage);
  stage.addEventListener("pointermove", point);
  stage.addEventListener("pointerleave", resetPointer);
  canvas.addEventListener("webglcontextlost", loseContext);
  canvas.addEventListener("webglcontextrestored", restoreContext);
  document.addEventListener("visibilitychange", updateAnimation);
  motion.addEventListener("change", updateAnimation);

  // The poster stays visible until the models and HDRI are in; if they fail, it stays.
  loadAssets()
    .then(assets => {
      if (disposed) {
        assets.environment.dispose();
        return;
      }
      placeModels(assets);
      update(0);
      resize();
      updateAnimation();
      if (!lost) onReady(true);
    })
    .catch(() => {
      if (!disposed) onReady(false);
    });

  return {
    setPaused(value: boolean) {
      paused = value;
      updateAnimation();
    },
    dispose() {
      disposed = true;
      sizeObserver.disconnect();
      visibilityObserver.disconnect();
      stage.removeEventListener("pointermove", point);
      stage.removeEventListener("pointerleave", resetPointer);
      canvas.removeEventListener("webglcontextlost", loseContext);
      canvas.removeEventListener("webglcontextrestored", restoreContext);
      document.removeEventListener("visibilitychange", updateAnimation);
      motion.removeEventListener("change", updateAnimation);
      renderer.setAnimationLoop(null);
      const seen = new Set<{ dispose(): void }>(disposables);
      scene.traverse(object => {
        if (!(object instanceof Mesh)) return;
        seen.add(object.geometry);
        for (const material of [object.material].flat() as Material[]) {
          seen.add(material);
          for (const value of Object.values(material)) if (value instanceof Texture) seen.add(value);
        }
      });
      for (const item of seen) item.dispose();
      updates.dispose();
      reflections?.dispose();
      equirect?.dispose();
      renderer.dispose();
    },
  };
}
