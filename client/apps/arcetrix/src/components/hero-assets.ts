import {
  Box3, EquirectangularReflectionMapping, Group, Mesh, Vector3,
  type MeshPhysicalMaterial, type MeshStandardMaterial, type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ASSETS, BOTTLE_HEIGHT, BOTTLES, PARCEL_SIZE, REGISTER } from "./hero-layout";

export async function loadAssets() {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [environment, register, bottles, parcel] = await Promise.all([
    new HDRLoader().loadAsync(ASSETS.environment),
    gltf.loadAsync(ASSETS.register),
    gltf.loadAsync(ASSETS.bottles),
    gltf.loadAsync(ASSETS.parcel),
  ]);
  environment.mapping = EquirectangularReflectionMapping;
  return { environment, register: register.scene, bottles: bottles.scene, parcel: parcel.scene };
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


export function placeModels(assets: Awaited<ReturnType<typeof loadAssets>>, till: Group, cellar: Group, count: number) {
  const orders: Group[] = [];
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
    holder.position.set(spec.offset[0], .13, spec.offset[1]);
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
      child.material = material;
      child.castShadow = true;
    }
  });
  for (let i = 0; i < count; i++) {
    const parcel = new Group();
    parcel.add(i === 0 ? assets.parcel : assets.parcel.clone());
    orders.push(parcel);
  }
  return orders;
}
