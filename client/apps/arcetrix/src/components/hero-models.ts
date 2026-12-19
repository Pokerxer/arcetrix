// Static set. The scene owns the GPU resources and disposes the entire tree on unmount.
import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, QuadraticBezierCurve3, RingGeometry, ShadowMaterial,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  CHANNELS, CORE, COUNTER, FLOOR_RINGS, MARK, PAD, REGISTER, SHOP_WINDOW, TONES,
  trackControlPoints, type Channel, type Vec3,
} from "./hero-layout";

function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  draw(canvas.getContext("2d")!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function part(parent: Group, shape: BufferGeometry, material: Material, at: Vec3, cast = true) {
  const mesh = new Mesh(shape, material);
  mesh.position.set(...at);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function block(parent: Group, size: Vec3, material: Material, at: Vec3, radius = .04) {
  return part(parent, new RoundedBoxGeometry(...size, 2, radius), material, at);
}

export function createModels(world: Group) {
  const graphite = new MeshPhysicalMaterial({
    color: TONES.core, roughness: .34, metalness: .55, clearcoat: .45, clearcoatRoughness: .24,
  });
  const porcelain = new MeshPhysicalMaterial({ color: TONES.pad, roughness: .55, clearcoat: .25 });
  const metal = new MeshStandardMaterial({ color: "#afb2bb", metalness: .68, roughness: .33 });
  const red = new MeshStandardMaterial({ color: TONES.accentDark, roughness: .4 });
  const seam = new MeshStandardMaterial({ color: TONES.accent, emissive: TONES.accent, roughness: .5 });
  const brass = new MeshStandardMaterial({ color: "#deab69", metalness: .38, roughness: .42 });
  const contact = new MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    map: texture(ctx => {
      const gradient = ctx.createRadialGradient(128,128,0,128,128,128);
      gradient.addColorStop(0, "rgba(22,15,28,.56)");
      gradient.addColorStop(.48, "rgba(22,15,28,.23)");
      gradient.addColorStop(1, "rgba(22,15,28,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,256,256);
    }),
  });
  function ground(parent: Group, width: number, depth: number) {
    const shadow = part(parent, new PlaneGeometry(width,depth), contact, [0,.006,0], false);
    shadow.rotation.x = -Math.PI / 2;
    shadow.renderOrder = -1;
  }

  const floor = part(world, new PlaneGeometry(32,32), new ShadowMaterial({ opacity: .24 }), [0,0,0], false);
  floor.rotation.x = -Math.PI / 2;
  const rings = new MeshBasicMaterial({ color: TONES.line, transparent: true, opacity: .22 });
  for (const r of FLOOR_RINGS) {
    part(world, new RingGeometry(r-.011,r+.011,160), rings, [0,.002,0], false).rotation.x = -Math.PI/2;
  }

  // Machined housing with a recessed illuminated gasket, status lamps and a printed lid.
  const { size, layers, gap, slab } = CORE;
  ground(world, size*1.9, size*1.9);
  for (let i=0; i<layers; i++) {
    const y = i*(slab+gap);
    block(world, [size,slab,size], graphite, [0,y+slab/2,0], .15);
    if (i<layers-1) block(world, [size-.13,gap+.08,size-.13], seam, [0,y+slab+gap/2,0], .07);
    block(world, [.29,.056,.018], i===2 ? porcelain : seam, [-.99,y+slab/2,size/2], .009);
  }
  const lid = new MeshBasicMaterial({
    map: texture(ctx => {
      ctx.translate(8,14);
      ctx.scale(6,6);
      ctx.fillStyle = "#ffffff";
      ctx.fill(new Path2D(MARK));
    }),
    transparent: true, toneMapped: false,
  });
  const logo = part(world, new PlaneGeometry(1.55,1.55), lid, [0,layers*(slab+gap)-gap+.006,0], false);
  logo.rotation.set(-Math.PI/2,Math.PI/4,0,"YXZ");

  const curves = new Map<Channel["id"], QuadraticBezierCurve3>();
  const rail = new MeshStandardMaterial({ color: TONES.track, roughness: .6 });
  const v = (p: Vec3) => new Vector3(...p);
  for (const channel of CHANNELS) {
    const base = new Group();
    base.position.set(...channel.position);
    world.add(base);
    ground(base,4.45,4.45);
    const { radius:r, height:h } = PAD;
    part(base, new CylinderGeometry(r,r-.09,h*.55,64), metal,[0,h*.275,0]);
    part(base, new CylinderGeometry(r-.035,r,h*.45,64), porcelain,[0,h*.775,0]);
    part(base, new RingGeometry(r-.17,r-.145,96), metal,[0,h+.004,0], false).rotation.x = -Math.PI/2;
    const [a,b,c] = trackControlPoints(channel);
    const path = new QuadraticBezierCurve3(v(a),v(b),v(c));
    curves.set(channel.id,path);
    part(world,new TubeGeometry(path,36,.047,8,false),rail,[0,0,0],false);
  }

  function station(id: Channel["id"], angle = 0) {
    const group = new Group();
    const [x,,z] = CHANNELS.find(c => c.id === id)!.position;
    group.position.set(x,PAD.height,z);
    group.rotation.y = angle;
    world.add(group);
    ground(group,3,2.7);
    return group;
  }

  // A miniature browser storefront, with a projecting canvas awning and curved valance.
  const site = station("website", Math.PI/4-.21);
  const { width:w, height:h, y, stripes } = SHOP_WINDOW;
  block(site,[w,h,.22],graphite,[0,y,0],.1);
  block(site,[w-.16,h-.24,.04],porcelain,[0,y-.025,.115]);
  block(site,[w-.4,.13,.67],metal,[0,.09,.02]);
  block(site,[1.2,.4,.21],graphite,[0,.24,0]);
  for (let i=0;i<stripes;i++) {
    const x = (i-(stripes-1)/2)*w/stripes;
    const fabric = i%2 ? porcelain : red;
    block(site,[w/stripes,.075,.74],fabric,[x,y+.84,.36],.018).rotation.x = .48;
    part(site,new CylinderGeometry(w/stripes/2,w/stripes/2,.087,24),fabric,[x,y+.68,.69]).rotation.x = Math.PI/2;
  }
  block(site,[1.13,.98,.04],metal,[-.66,1.05,.15]);
  block(site,[.59,.51,.17],red,[-.66,1,.24]);
  part(site,new TorusGeometry(.15,.034,8,24),red,[-.66,1.28,.22]);
  for (let i=0;i<3;i++) block(site,[1.05-i*.16,.056,.024],graphite,[.62-i*.08,1.36-i*.165,.15]);
  block(site,[.66,.18,.04],red,[.43,.72,.15]);

  const shop = station("pos",.18);
  const { width, height, depth } = COUNTER;
  block(shop,[width,height,depth],porcelain,[0,height/2,0],.08);
  block(shop,[width+.09,.1,depth+.09],graphite,[0,height,0]);
  block(shop,[width-.12,.1,depth+.02],metal,[0,.07,0]);
  block(shop,[1.84,.38,.035],metal,[0,.43,depth/2]);
  block(shop,[1.8,.34,.05],porcelain,[0,.43,depth/2]);
  block(shop,[.54,.05,.07],graphite,[0,.48,depth/2+.045]);
  const till = new Group();
  till.position.set(REGISTER.offset[0],height+.05,REGISTER.offset[1]);
  till.rotation.y = REGISTER.turn-.18;
  shop.add(till);
  block(shop,[.5,.61,.39],red,[.69,height+.35,-.15]);
  for (const z of [-.26,-.04]) part(shop,new TorusGeometry(.14,.024,8,24),brass,[.69,height+.66,z]);

  const cellar = station("marketplace");
  // Two brass rails keep the bottles in a shallow presentation tray.
  part(cellar,new CylinderGeometry(1.08,1.04,.13,56),graphite,[0,.065,0]);
  for (const level of [.13,.39]) {
    part(cellar,new TorusGeometry(1.04,.03,8,56),brass,[0,level,0]).rotation.x = Math.PI/2;
  }
  for (const x of [-1.04,1.04]) part(cellar,new CylinderGeometry(.03,.03,.26,8),brass,[x,.26,0]);
  return { curves, seam, till, cellar };
}
