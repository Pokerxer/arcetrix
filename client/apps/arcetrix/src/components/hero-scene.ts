import {
  DirectionalLight, Group, HemisphereLight, InstancedMesh, MathUtils, Mesh,
  MeshPhysicalMaterial, NeutralToneMapping, Object3D, OrthographicCamera, PCFShadowMap,
  PMREMGenerator, Scene, SphereGeometry, SRGBColorSpace, Texture, Vector3, WebGLRenderer,
  type DataTexture, type Material, type WebGLRenderTarget,
} from "three";
import { CHANNELS, ISO_SCALE, LABELS, TONES, VIEW, type LabelId, type Vec3 } from "./hero-layout";
import { loadAssets, placeModels } from "./hero-assets";
import { createModels } from "./hero-models";

const INBOUND_PER_TRACK = 1;
const OUTBOUND_PER_TRACK = 1;
const START_TIME = 2.1; // first frame shows parcels mid-track (also the reduced-motion frame)

const v = (p: Vec3) => new Vector3(p[0], p[1], p[2]);
const fract = (x: number) => x - Math.floor(x);
const ease = (edge0: number, edge1: number, x: number) => MathUtils.smoothstep(x, edge0, edge1);

function createReflections(renderer: WebGLRenderer, equirect: DataTexture) {
  const pmrem = new PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(equirect);
  } finally {
    pmrem.dispose();
  }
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
  sun.position.set(-4, 14, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new HemisphereLight(0xffffff, 0xd5d9e3, 0.35));

  const world = new Group();
  scene.add(world);

  const { curves, seam, till, cellar } = createModels(world);
  const updateMaterial = new MeshPhysicalMaterial({ color: TONES.accentDark, roughness: .27, clearcoat: 1 });
  let orders: Group[] = [];
  const updates = new InstancedMesh(new SphereGeometry(.105, 16, 10), updateMaterial, CHANNELS.length * OUTBOUND_PER_TRACK);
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
        const t = fract(elapsed * 0.18 + c * 0.065 + n / INBOUND_PER_TRACK);
        if (dt > 0 && lastInbound[index] > t) pulse = 1; // wrapped: an order reached Core
        lastInbound[index] = t;
        const parcel = orders[index];
        if (!parcel) continue;
        const fade = ease(0, 0.08, t) * (1 - ease(0.9, 1, t));
        const point = curve.getPoint(1 - t);
        parcel.position.set(point.x, 0.23 + Math.sin(Math.PI * t) * 0.12, point.z);
        parcel.rotation.y = t * Math.PI;
        parcel.scale.setScalar(Math.max(fade, 0.0001));
      }
      for (let n = 0; n < OUTBOUND_PER_TRACK; n++) {
        const t = fract(elapsed * 0.18 + c * 0.06 + n / OUTBOUND_PER_TRACK + 0.36);
        const fade = ease(0, 0.08, t) * (1 - ease(0.88, 1, t));
        placeDot(c * OUTBOUND_PER_TRACK + n, curve.getPoint(t), 0.12, fade);
      }
    });
    updates.instanceMatrix.needsUpdate = true;

    pulse = Math.max(0, pulse - dt * 1.4);
    seam.emissiveIntensity = 0.9 + pulse * 1.6;
    world.rotation.y = dt
      ? MathUtils.damp(world.rotation.y, Math.sin(elapsed * 0.22) * 0.027 + pointerX, 3, dt)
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
    if (lastFrame && time - lastFrame < 1000 / 32) return;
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
    pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.12;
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
      equirect = assets.environment;
      reflections = createReflections(renderer, equirect);
      scene.environment = reflections.texture;
      orders = placeModels(assets, till, cellar, CHANNELS.length * INBOUND_PER_TRACK);
      world.add(...orders);
      loaded = true;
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
      const seen = new Set<{ dispose(): void }>();
      scene.traverse(object => {
        if (!(object instanceof Mesh)) return;
        seen.add(object.geometry);
        for (const material of [object.material].flat() as Material[]) {
          seen.add(material);
          for (const value of Object.values(material)) if (value instanceof Texture) seen.add(value);
        }
      });
      for (const item of seen) item.dispose();
      sun.shadow.dispose();
      updates.dispose();
      reflections?.dispose();
      equirect?.dispose();
      renderer.dispose();
    },
  };
}
