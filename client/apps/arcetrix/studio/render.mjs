// Offline scene export. No part of this module is imported by a page.
import * as T from "three";
import { loadAssets, placeModels } from "../src/components/hero-assets.ts";
import { counter, warehouse, reports } from "./workspaces.mjs";
import { lounge, desktop, mobile } from "./showroom.mjs";
import { cellar, dispatch } from "./market.mjs";

const subjects = { counter, warehouse, reports, lounge, desktop, mobile, cellar, dispatch };
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(1280, 896);
renderer.toneMapping = T.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const camera = new T.OrthographicCamera(-4, 4, 2.8, -2.8, 0.1, 80);
const scene = new T.Scene();
const sun = new T.DirectionalLight(0xfff6f3, 1.82);
sun.position.set(-4, 11, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 32 });
sun.shadow.radius = 6;
sun.shadow.normalBias = 0.008;
sun.shadow.bias = -0.00025;
scene.add(sun, new T.HemisphereLight(0xffffff, 0xded5d0, 0.46));
const ground = new T.Mesh(new T.PlaneGeometry(28, 28), new T.ShadowMaterial({ opacity: 0.145 }));
// Fade the studio floor before the transparent frame edges.
ground.material.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <tonemapping_fragment>",
    `
    vec2 uv = gl_FragCoord.xy / vec2(1280.,896.);
    vec2 edge = min(uv,1.-uv);
    gl_FragColor.a *= smoothstep(0.,.13,edge.x) * smoothstep(0.,.08,edge.y);
    #include <tonemapping_fragment>
  `,
  );
};
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

export async function render(images) {
  const assets = await loadAssets();
  const bottles = new T.Group();
  placeModels(assets, new T.Group(), bottles, 0);
  scene.environment = assets.environment;
  scene.environmentIntensity = 0.8;
  bottles.children.forEach((b, i) =>
    b.traverse((part) => {
      if (!part.isMesh || !part.material.transmission) return;
      const glass = (part.material = part.material.clone());
      glass.transmission = 0.16;
      glass.color.set(["#203c26", "#281a20", "#5d2a1b", "#72602b"][i]);
      glass.roughness = 0.21;
      glass.specularIntensity = 0.58;
    }),
  );
  const inputs = { bottles: bottles.children };
  for (const [key, src] of Object.entries(images)) {
    const texture = await new T.TextureLoader().loadAsync(src);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 8;
    inputs[key] = texture;
  }
  for (const [name, create] of Object.entries(subjects)) {
    const subject = new T.Group();
    scene.add(subject);
    create(subject, inputs);
    const y = { cellar: 2.12, dispatch: 1.95, mobile: 2.26, lounge: 1.71, desktop: 1.97 }[name] ?? 1.86;
    camera.position.set(3.77, y + (name === "cellar" ? 4.2 : 5.2), 16);
    camera.lookAt(0, y, 0);
    renderer.render(scene, camera);
    const image = new Image();
    image.src = renderer.domElement.toDataURL("image/webp", 0.93);
    image.alt = name;
    image.id = name;
    document.body.append(image);
    scene.remove(subject);
  }
  renderer.dispose();
}
