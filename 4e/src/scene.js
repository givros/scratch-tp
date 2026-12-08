import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const EDGE = 9.2;
const HALF_ROAD = 2.85;
const CAR_LANE = 1.42;
const WALK_X = 4.36;
const TRACK_END = 10.65;
const CLEARANCE = 2.66;
const EMPTY_STATE = { signals: { a1: 'red', a2: 'red', b1: 'red', b2: 'red', pedestrian: 'red', pedestrian2: 'red' }, counter: 0 };
const PI = Math.PI;
const INTERSECTION_LIGHTS = [
  { id: 'a1', number: 1, x: -3.54, z: 3.19, facing: -PI / 2 - .22, labelSide: 1 },
  { id: 'a2', number: 2, x: 5.2, z: -3.24, facing: PI / 2 - .22, labelSide: 1 },
  { id: 'b1', number: 3, x: 3.2, z: 3.47, facing: 0, labelSide: -1 },
  { id: 'b2', number: 4, x: -3.2, z: -3.52, facing: PI, labelSide: 1 },
];

function surface(color, roughness = 0.7, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  draw(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function groundTexture(base, seed, paved = false) {
  const random = seededRandom(seed);
  const texture = canvasTexture(256, (ctx, size) => {
    const pixels = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const stone = paved ? ((Math.floor(x / 32) + Math.floor(y / 48) * 9) % 7 - 3) * 1.2 : 0;
        const joint = paved && (y % 48 === 0 || (x + (Math.floor(y / 48) % 2) * 16) % 32 === 0) ? -24 : 0;
        const noise = (random() - 0.5) * (paved ? 13 : 26) + Math.sin(x / 19 + y / 12) * 1.7 + joint + stone;
        for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = base[channel] + noise;
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0, shadows = true) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = shadows;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, mat, x, y, z, width, height, depth, detail = 0) {
  const geometry = detail > 0
    ? new RoundedBoxGeometry(width, height, depth, 2, Math.min(detail, width * .44, height * .44, depth * .44))
    : new THREE.BoxGeometry(width, height, depth);
  return mesh(parent, geometry, mat, x, y, z);
}

function cylinder(parent, mat, x, y, z, radius, height, segments = 12) {
  return mesh(parent, new THREE.CylinderGeometry(radius, radius, height, segments), mat, x, y, z);
}

function pipe(parent, mat, start, end, radius, tip = radius) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const middle = a.addScaledVector(direction, 0.5);
  const piece = mesh(parent, new THREE.CylinderGeometry(tip, radius, direction.length(), 9), mat,
    middle.x, middle.y, middle.z);
  piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return piece;
}

function verticalFace(parent, mat, points) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return mesh(parent, geo, mat);
}

function materials() {
  return {
    asphalt: new THREE.MeshStandardMaterial({ map: groundTexture([75, 79, 81], 219), roughness: 0.98 }),
    stones: new THREE.MeshStandardMaterial({ map: groundTexture([159, 156, 147], 714, true), roughness: 0.94 }),
    foundation: surface(0x536069, 0.87),
    curb: surface(0xb9b0a2),
    paint: surface(0xe7e2d2),
    asphaltPatch: surface(0x484f53, 0.98),
    steel: surface(0x51616a, .47, .36),
    metal: surface(0x8c9a9e, .46, .45),
    black: surface(0x252b30, .65),
    rubber: surface(0x242528, .91),
    housing: surface(0x30363c, .58),
    visor: new THREE.MeshStandardMaterial({ color: 0x30353b, roughness: .83, side: THREE.DoubleSide }),
    tintedGlass: new THREE.MeshStandardMaterial({ color: 0x253e4a, roughness: .25, metalness: .39, side: THREE.DoubleSide }),
    glassSeal: surface(0x1a2327, 0.46),
    silver: surface(0xa6aeb2, .4, .55),
    headLamp: surface(0xe9f3ef, .3, .32),
    tailLamp: surface(0xb62635, .29, .15),
    lampShade: surface(0x53616b, .52, .31),
    lampGlass: surface(0xe8ecdc, .35),
    plaster: surface(0xc0ad98),
    render: surface(0xb7bbb4),
    trim: surface(0xcac0ad),
    slate: surface(0x4d565d),
    stone: surface(0x929087),
    treeTrunk: surface(0x6f5842, .9),
    leaf: [0x52654b, 0x637652, 0x7d8960, 0x5d714f].map(color => surface(color, .94)),
    earth: surface(0x6d6956, .99),
    grass: surface(0x697760, .99),
    bench: surface(0x87674c, .72),
    yellow: surface(0xe3aa39, .55),
    reflector: surface(0xdacdb2, .37),
  };
}

function pavementUV(geometry, scale) {
  const vertices = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < vertices.count; i++) uv.setXY(i, vertices.getX(i) / scale, vertices.getZ(i) / scale);
  return geometry;
}

function roadPlane(parent, mat, x, z, width, depth) {
  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-PI / 2).translate(x, 0.02, z);
  return mesh(parent, pavementUV(geometry, 2.9), mat, 0, 0, 0, false);
}

function cornerShape(sx, sz, start, radius) {
  const mapPoint = (x, z) => new THREE.Vector2(x * sx, -z * sz);
  const points = [mapPoint(start + radius, start), mapPoint(EDGE, start), mapPoint(EDGE, EDGE),
    mapPoint(start, EDGE), mapPoint(start, start + radius)];
  for (let i = 1; i < 9; i++) {
    const angle = PI + i / 9 * PI / 2;
    points.push(mapPoint(start + radius * (1 + Math.cos(angle)), start + radius * (1 + Math.sin(angle))));
  }
  return new THREE.Shape(points);
}

function curbCorner(parent, mats, sx, sz) {
  const shape = cornerShape(sx, sz, HALF_ROAD, .81);
  const block = new THREE.ExtrudeGeometry(shape, { depth: .12, bevelEnabled: false, curveSegments: 1 });
  mesh(parent, block.rotateX(-PI / 2), mats.curb);
  const sidewalk = new THREE.ShapeGeometry(cornerShape(sx, sz, HALF_ROAD + .14, .78));
  sidewalk.rotateX(-PI / 2);
  mesh(parent, pavementUV(sidewalk, 3.2), mats.stones, 0, .122, 0, false);
}

function marking(parent, material, x, z, width, depth, y = .023) {
  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-PI / 2);
  return mesh(parent, geometry, material, x, y, z, false);
}

function createGround(parent, mats, secondCrossing) {
  const base = box(parent, mats.foundation, 0, -.34, 0, EDGE * 2, .59, EDGE * 2, .15);
  base.castShadow = false;
  roadPlane(parent, mats.asphalt, 0, 0, EDGE * 2, HALF_ROAD * 2);
  const arm = (EDGE - HALF_ROAD) * .5;
  roadPlane(parent, mats.asphalt, 0, -(HALF_ROAD + arm), HALF_ROAD * 2, arm * 2);
  roadPlane(parent, mats.asphalt, 0, HALF_ROAD + arm, HALF_ROAD * 2, arm * 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) curbCorner(parent, mats, sx, sz);

  for (let i = 0; i < 9; i++) marking(parent, mats.paint, WALK_X, -2.55 + i * .6375, 1.25, .389);
  if (secondCrossing) {
    for (let i = 0; i < 9; i++) marking(parent, mats.paint, -2.55 + i * .6375, WALK_X, .389, 1.25);
  }
  for (const x of [-8.35, -6.8, -5.25, -3.72, 5.86, 7.39, 8.67]) marking(parent, mats.paint, x, 0, .78, .074);
  const centerLine = secondCrossing ? [-8.35, -6.81, -5.27, -3.73, 6.81, 8.35]
    : [-8.35, -6.81, -5.27, -3.73, 3.73, 5.27, 6.81, 8.35];
  for (const z of centerLine) {
    marking(parent, mats.paint, 0, z, .074, .78);
  }
  for (const [x, z, width, depth] of [[-3.54, CAR_LANE, .14, 2.58], [5.26, -CAR_LANE, .14, 2.58],
    [-CAR_LANE, -3.55, 2.58, .14], [CAR_LANE, secondCrossing ? 5.26 : 3.55, 2.58, .14]]) {
    marking(parent, mats.paint, x, z, width, depth);
  }
  for (const [x, z] of [[-5.4, -2.49], [3.39, 2.55], [2.57, -6.23], [-2.57, 7.1]]) {
    const frame = box(parent, mats.black, x, .029, z, .31, .035, .26);
    frame.castShadow = false;
    for (let i = -2; i <= 2; i++) box(parent, mats.steel, x + i * .054, .05, z, .017, .012, .22).castShadow = false;
  }
  const vent = cylinder(parent, mats.asphaltPatch, -.7, .021, 1.96, .24, .012, 28);
  vent.castShadow = false;
  for (let i = -2; i <= 2; i++) marking(parent, mats.asphalt, -.7 + i * .047, 1.96, .012, .27, .03);

  tactilePaving(parent, mats);
  if (secondCrossing) {
    const perpendicular = new THREE.Group();
    perpendicular.rotation.y = -PI / 2;
    parent.add(perpendicular);
    tactilePaving(perpendicular, mats);
  }
}

function tactilePaving(parent, mats) {
  for (const z of [-3.02, 3.02]) {
    box(parent, mats.reflector, WALK_X, .123, z, 1.29, .027, .27);
    for (let row = -1; row <= 1; row++) for (let col = -5; col <= 5; col++) {
      const bump = cylinder(parent, mats.trim, WALK_X + col * .105, .144, z + row * .075, .027, .016, 8);
      bump.castShadow = false;
    }
  }
}

function createSignalGround(parent, mats) {
  box(parent, mats.foundation, 0, -.28, 0, 7.6, .48, 5.2, .10).castShadow = false;
  roadPlane(parent, mats.asphalt, -1.05, 0, 5.5, 5.2);
  box(parent, mats.curb, 2.75, .035, 0, 2.10, .17, 5.2, .019);
  const sidewalk = new THREE.PlaneGeometry(1.94, 5.16).rotateX(-PI / 2).translate(2.81, .122, 0);
  mesh(parent, pavementUV(sidewalk, 3.2), mats.stones, 0, 0, 0, false);
  marking(parent, mats.paint, .28, .52, 2.55, .16);
  for (const z of [-1.66, -.38, .90, 2.18]) marking(parent, mats.paint, -1.06, z, .074, .74);
  const grate = box(parent, mats.black, 1.49, .028, 1.80, .30, .036, .28, .017);
  grate.castShadow = false;
  for (let i = -2; i <= 2; i++) box(parent, mats.steel, 1.49 + i * .052, .049, 1.8, .017, .011, .23).castShadow = false;
}

function litWindow(parent, mats, x, year, z, w, h) {
  box(parent, mats.trim, x, year, z, w + .13, h + .14, .075, .018);
  box(parent, mats.tintedGlass, x, year, z + .055, w, h, .032, .01);
  box(parent, mats.trim, x, year, z + .078, .033, h, .019);
  box(parent, mats.trim, x, year - .003, z + .078, w, .032, .019);
  box(parent, mats.trim, x, year - h / 2 - .064, z + .087, w + .16, .052, .13, .012);
}

function roof(parent, mat, width, depth, base, rise) {
  const x = width * .5;
  const z = depth * .5;
  const ridge = x * .58;
  const eaves = [[-x, base, z], [x, base, z], [x, base, -z], [-x, base, -z]];
  const left = [-ridge, base + rise, 0];
  const right = [ridge, base + rise, 0];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...eaves, left, right].flat(), 3));
  geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 3, 4, 2, 4, 5, 3, 0, 4]);
  geometry.computeVertexNormals();
  mesh(parent, geometry, mat);
  box(parent, mat, 0, base + rise, 0, ridge * 2 + .09, .04, .065, .012);
}

function house(parent, mats, x, z, width, depth, height, orientation, tall) {
  const building = new THREE.Group();
  building.position.set(x, .12, z);
  building.rotation.y = orientation;
  parent.add(building);
  const facade = tall ? mats.plaster : mats.render;
  box(building, facade, 0, height / 2, 0, width, height, depth, .045);
  const front = depth / 2;
  box(building, mats.stone, 0, .13, 0, width + .045, .23, depth + .045, .018);
  box(building, mats.trim, 0, height - .1, 0, width + .15, .12, depth + .15, .023);
  roof(building, mats.slate, width + .22, depth + .22, height - .025, tall ? .63 : .42);
  box(building, mats.plaster, -width * .23, height + .33, -.23, .26, .65, .25, .023);
  box(building, mats.stone, -width * .23, height + .66, -.23, .32, .071, .31, .012);

  if (tall) {
    box(building, mats.trim, 0, 1.02, front + .036, width + .08, .069, .11);
    for (const wx of [-width * .29, 0, width * .29]) litWindow(building, mats, wx, 1.57, front, .37, .55);
    box(building, mats.tintedGlass, 0, .53, front + .035, width * .82, .76, .07, .018);
    for (const wx of [-width * .43, -width * .14, width * .15, width * .43]) {
      box(building, mats.trim, wx, .53, front + .087, .069, .79, .09);
    }
    box(building, mats.trim, 0, .91, front + .08, width * .9, .07, .103);
    box(building, mats.steel, 0, 1.0, front + .20, width * .92, .075, .40, .026).rotation.x = -.20;
  } else {
    litWindow(building, mats, -width * .25, .64, front, .46, .51);
    litWindow(building, mats, width * .25, .64, front, .46, .51);
    box(building, mats.steel, 0, .45, front + .03, .38, .79, .056, .015);
    box(building, mats.tintedGlass, 0, .57, front + .07, .25, .38, .021);
  }

  for (const side of [-1, 1]) {
    for (let z of [-depth * .23, depth * .23]) {
      if (tall) {
        const window = new THREE.Group();
        window.position.set(side * width / 2, 0, z);
        window.rotation.y = side * PI / 2;
        building.add(window);
        litWindow(window, mats, 0, 1.56, 0, .34, .55);
      }
    }
    for (const z of [-depth / 2 + .12, depth / 2 - .12]) {
      const drain = cylinder(building, mats.stone, side * (width / 2 + .03), height * .48, z, .029, height * .93, 8);
      drain.castShadow = false;
    }
  }
}

function tree(parent, mats, x, z, size, seed) {
  const random = seededRandom(seed);
  const grow = new THREE.Group();
  grow.position.set(x, .12, z);
  grow.scale.setScalar(size);
  parent.add(grow);
  pipe(grow, mats.treeTrunk, [0, 0, 0], [.05, 2.02, .014], .12, .049);
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4;
    const spread = .36 + random() * .52;
    const height = 1.36 + random() * .98;
    const px = Math.cos(angle) * spread;
    const pz = Math.sin(angle) * spread;
    if (i < 6) pipe(grow, mats.treeTrunk, [0.02, .66 + i * .1, 0], [px * .82, height, pz * .82], .054 - i * .005, .017);
    const geometry = new THREE.IcosahedronGeometry(.35 + random() * .26, 2);
    const points = geometry.getAttribute('position');
    for (let k = 0; k < points.count; k++) {
      const noisiness = 1 + .21 * Math.sin(points.getX(k) * 39 + points.getY(k) * 18 + points.getZ(k) * 35);
      points.setXYZ(k, points.getX(k) * noisiness, points.getY(k) * noisiness, points.getZ(k) * noisiness);
    }
    geometry.computeVertexNormals();
    const tuft = mesh(grow, geometry, mats.leaf[i % mats.leaf.length], px, height, pz);
    tuft.rotation.set(random(), random(), random());
    tuft.scale.set(.98 + random() * .18, .77 + random() * .22, 1.06);
  }
}

function bollard(parent, mats, x, z) {
  cylinder(parent, mats.steel, x, .34, z, .062, .44, 10);
  cylinder(parent, mats.reflector, x, .53, z, .066, .052, 10);
  mesh(parent, new THREE.SphereGeometry(.062, 10, 7, 0, 2 * PI, 0, PI / 2), mats.steel, x, .562, z);
}

function streetlamp(parent, mats, x, z, towardX, towardZ) {
  cylinder(parent, mats.steel, x, .205, z, .108, .17);
  pipe(parent, mats.steel, [x, .24, z], [x, 2.92, z], .059, .038);
  pipe(parent, mats.steel, [x, 2.89, z], [x + towardX * .50, 3.19, z + towardZ * .50], .039, .035);
  const a = box(parent, mats.lampShade, x + towardX * .57, 3.17, z + towardZ * .57, .26, .105, .39, .05);
  a.rotation.y = Math.atan2(towardX, towardZ);
  const b = box(parent, mats.lampGlass, a.position.x, 3.12, a.position.z, .19, .052, .29, .023);
  b.rotation.y = a.rotation.y;
}

function surroundings(parent, mats) {
  house(parent, mats, -6.75, -7.02, 3.9, 3.42, 2.37, .0, true);
  house(parent, mats, 7.07, -7.02, 3.35, 3.26, 1.46, 0, false);
  for (const [x, z, width, depth] of [[7.35, 7.11, 3.08, 3.45], [-7.37, 7.22, 3.08, 3.30], [-7.65, -4.13, 2.73, 1.09]]) {
    box(parent, mats.stone, x, .155, z, width + .17, .11, depth + .17, .015);
    box(parent, mats.grass, x, .214, z, width, .043, depth, .015);
  }
  tree(parent, mats, -8.13, 7.36, .86, 247);
  tree(parent, mats, 7.7, 7.33, .77, 430);
  tree(parent, mats, 4.63, -7.8, .83, 401);
  tree(parent, mats, -8.0, -4.25, .7, 929);

  for (const side of [-1, 1]) for (const dx of [0, .69, 1.38]) {
    bollard(parent, mats, 3.34 + dx, side * 3.13);
  }
  for (const z of [-3.32, 3.32]) for (const x of [-5.55, -4.84, -4.13]) bollard(parent, mats, x, z);
  streetlamp(parent, mats, -5.9, -3.08, 0, 1);
  streetlamp(parent, mats, -3.22, 5.70, 1, 0);
  streetlamp(parent, mats, 3.13, -5.35, -1, 0);
  streetlamp(parent, mats, 6.96, 3.14, 0, -1);

  for (const [x, z] of [[6.0, 6.75], [-6.12, 6.72]]) {
    box(parent, mats.steel, x, .26, z - .47, .14, .28, .10);
    box(parent, mats.steel, x, .26, z + .47, .14, .28, .10);
    for (const step of [-.11, 0, .11]) box(parent, mats.bench, x + step, .406, z, .086, .052, 1.24, .009);
    for (const dx of [-.46, .46]) pipe(parent, mats.steel, [x + .12, .38, z + dx], [x + .25, .85, z + dx], .020);
    for (const row of [.60, .75]) box(parent, mats.bench, x + .228, row, z, .052, .10, 1.24, .014).rotation.z = -.16;
  }
  box(parent, mats.stone, -6.92, .47, -3.27, .69, .69, .35, .043);
  box(parent, mats.steel, -6.92, .48, -3.081, .61, .57, .036, .015);
  box(parent, mats.metal, -6.72, .49, -3.057, .028, .14, .021);
}

function signalPole(parent, mats, x, z, facing, height) {
  const pole = new THREE.Group();
  pole.position.set(x, .12, z);
  pole.rotation.y = facing;
  parent.add(pole);
  cylinder(pole, mats.housing, 0, .063, 0, .14, .126);
  cylinder(pole, mats.steel, 0, height / 2, 0, .071, height);
  cylinder(pole, mats.metal, 0, height + .012, 0, .077, .035);
  return pole;
}

function trafficLens(parent, mats, y) {
  const rim = new THREE.TorusGeometry(.174, .022, 7, 24);
  mesh(parent, rim, mats.black, 0, y, .197);
  const lens = new THREE.MeshStandardMaterial({ color: 0x30383a, emissive: 0x000000, roughness: .30 });
  const dome = new THREE.SphereGeometry(.162, 22, 10);
  dome.scale(1, 1, .32);
  mesh(parent, dome, lens, 0, y, .196, false);
  const shroud = new THREE.CylinderGeometry(.202, .202, .154, 21, 1, true, PI / 2, PI);
  shroud.rotateX(PI / 2);
  mesh(parent, shroud, mats.visor, 0, y, .247);
  return lens;
}

const SIGNAL_COLORS = {
  red: [0x53242b, 0xff4047],
  amber: [0x51402c, 0xffbf43],
  green: [0x244137, 0x42f499],
};

function trafficHead(parent, mats, x, z, facing) {
  const pole = signalPole(parent, mats, x, z, facing, 3.35);
  box(pole, mats.steel, 0, 2.58, .048, .21, .22, .275, .025);
  box(pole, mats.housing, 0, 2.57, .14, .535, 1.47, .245, .075);
  box(pole, mats.black, 0, 2.57, .258, .462, 1.35, .038, .046);
  const lensGroup = new THREE.Group();
  lensGroup.position.z = .097;
  pole.add(lensGroup);
  const lights = {red: trafficLens(lensGroup, mats, 3.006), amber: trafficLens(lensGroup, mats, 2.566),
    green: trafficLens(lensGroup, mats, 2.126)};
  return (value) => {
    for (const [color, [dark, bright]] of Object.entries(SIGNAL_COLORS)) {
      const lamp = lights[color];
      const on = value === color;
      lamp.color.setHex(on ? bright : dark);
      lamp.emissive.setHex(on ? bright : 0);
      lamp.emissiveIntensity = on ? 1.36 : 0;
    }
  };
}

function signalNumber(parent, camera, { x, z, number, labelSide, height = 2.99 }) {
  const size = 128;
  const colors = { red: '#ff7770', amber: '#ffd371', green: '#6be6ae' };
  const center = labelSide > 0 ? 79 : 49;
  const draw = (context, value) => {
    context.clearRect(0, 0, size, size);
    context.lineWidth = 5;
    context.strokeStyle = '#dce4ef';
    context.beginPath();
    context.moveTo(center, 64);
    context.lineTo(labelSide > 0 ? 10 : 118, 64);
    context.stroke();
    context.beginPath();
    context.arc(center, 64, 34, 0, 2 * PI);
    context.fillStyle = '#142536';
    context.fill();
    context.strokeStyle = colors[value];
    context.stroke();
    context.fillStyle = '#fff';
    context.font = `bold ${typeof number === 'string' ? 45 : 53}px Arial`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(number, center, 65);
  };
  const map = canvasTexture(size, context => draw(context, 'red'));
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false }));
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  marker.position.set(x, height, z).addScaledVector(right, labelSide * .88);
  marker.scale.set(1.23, 1.23, 1);
  marker.renderOrder = 2;
  parent.add(marker);
  let color = 'red';
  return (value) => {
    if (value === color) return;
    draw(map.image.getContext('2d'), value);
    map.needsUpdate = true;
    color = value;
  };
}

function pedestrianTexture(active) {
  return canvasTexture(256, (ctx) => {
    ctx.fillStyle = '#181d23';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#232b30';
    ctx.fillRect(8, 24, 240, 208);
    const person = (walk, x, color, on) => {
      ctx.save();
      ctx.translate(x, 15);
      ctx.fillStyle = ctx.strokeStyle = on ? color : '#384247';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(0, 46, 15, 0, 2 * PI);
      ctx.fill();
      ctx.beginPath();
      const paths = walk ? [[[-5, 74], [-15, 112], [15, 124]], [[-7, 75], [10, 90], [29, 132]],
        [[-7, 78], [-37, 111], [-49, 112]], [[-15, 113], [6, 148], [30, 190]], [[-12, 115], [-37, 155], [-43, 195]]]
        : [[[0, 72], [0, 128]], [[-5, 75], [-21, 93], [-30, 128]], [[5, 75], [21, 93], [30, 128]],
          [[0, 126], [-13, 158], [-15, 196]], [[0, 126], [13, 158], [15, 196]]];
      for (const [first, ...rest] of paths) {
        ctx.moveTo(...first);
        for (const point of rest) ctx.lineTo(...point);
      }
      ctx.stroke();
      ctx.restore();
    };
    person(false, 67, '#ff505a', active === 'red');
    person(true, 193, '#6dffc0', active === 'green');
    ctx.fillStyle = 'rgba(24,36,39,0.27)';
    for (let x = 2; x < 256; x += 6) for (let y = 4; y < 256; y += 6) ctx.fillRect(x, y, 2, 2);
  });
}

function makeCountdown(pole, mats) {
  box(pole, mats.housing, 0, 2.83, .11, .65, .586, .26, .075);
  box(pole, mats.black, 0, 2.83, .25, .53, .476, .049, .026);
  const display = document.createElement('canvas');
  display.width = 160;
  display.height = 140;
  const ctx = display.getContext('2d');
  const map = new THREE.CanvasTexture(display);
  map.colorSpace = THREE.SRGBColorSpace;
  mesh(pole, new THREE.PlaneGeometry(.495, .433), new THREE.MeshBasicMaterial({ map }), 0, 2.83, .276, false);
  let previous;
  return (number) => {
    const count = number === null ? '' : String(THREE.MathUtils.clamp(Math.floor(Number(number) || 0), 0, 999));
    if (count === previous) return;
    previous = count;
    ctx.fillStyle = '#211c16';
    ctx.fillRect(0, 0, 160, 140);
    ctx.font = `700 ${count.length > 2 ? 72 : 116}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffcb60';
    ctx.fillText(count, 80, 77);
    map.needsUpdate = true;
  };
}

function pedestrianHead(parent, mats, facing, z, poleMaps) {
  const pole = signalPole(parent, mats, WALK_X, z, facing, 3.17);
  box(pole, mats.housing, 0, 2.24, .11, .837, .56, .27, .07);
  box(pole, mats.black, 0, 2.24, .25, .75, .494, .037, .058);
  const faces = new THREE.MeshBasicMaterial({ map: poleMaps.red });
  mesh(pole, new THREE.PlaneGeometry(.69, .425), faces, 0, 2.24, .273, false);
  const countdown = makeCountdown(pole, mats);
  box(pole, mats.yellow, 0, 1.03, .075, .245, .42, .17, .039);
  box(pole, mats.housing, 0, 1.13, .17, .19, .134, .027, .024);
  const led = new THREE.MeshStandardMaterial({ color: 0x483939, roughness: .45, emissive: 0x000000 });
  box(pole, led, 0, 1.138, .192, .105, .027, .014, .009);
  const push = cylinder(pole, mats.reflector, 0, .95, .184, .067, .055, 22);
  push.rotation.x = PI / 2;
  return (signal, counter, requested) => {
    faces.map = poleMaps[signal] ?? poleMaps.red;
    countdown(counter);
    led.color.setHex(requested ? 0xf58a5b : 0x483939);
    led.emissive.setHex(requested ? 0xff630d : 0);
  };
}

function pedestrianCrossing(parent, camera, mats, poleMaps, number) {
  const crossing = new THREE.Group();
  parent.add(crossing);
  const perpendicular = number === 2;
  if (perpendicular) crossing.rotation.y = -PI / 2;
  const heads = [pedestrianHead(crossing, mats, perpendicular ? .16 : 0, -3.24, poleMaps),
    pedestrianHead(crossing, mats, perpendicular ? PI - .22 : PI, 3.24, poleMaps)];
  const people = [pedestrian(crossing, perpendicular ? 0x777399 : 0x9a5843, 0xd4a17e, mats, WALK_X - .31, 1),
    pedestrian(crossing, perpendicular ? 0x77794c : 0x467c79, 0x9c6c51, mats, WALK_X + .31, -1)];
  const setMarker = number ? signalNumber(parent, camera, {
    x: perpendicular ? -3.24 : WALK_X,
    z: perpendicular ? WALK_X : -3.24,
    number: `P${number}`,
    labelSide: -1,
    height: 2.36,
  }) : null;
  let previous;

  return (signal, counter, requested, dt, restart) => {
    const display = number && signal !== 'green' ? null : counter;
    const changed = !previous || signal !== previous.signal || display !== previous.display || requested !== previous.requested;
    if (changed) {
      heads.forEach(set => set(signal, display, requested));
      setMarker?.(signal);
      previous = { signal, display, requested };
    }
    movePeople(people, signal, dt, restart);
    return changed;
  };
}

function axisPlate(parent, mats, label, x, z, facing) {
  const post = new THREE.Group();
  post.position.set(x, .12, z);
  post.rotation.y = facing;
  parent.add(post);
  cylinder(post, mats.steel, 0, .74, 0, .037, 1.48);
  box(post, mats.metal, 0, 1.45, .012, 1.09, .37, .057, .023);
  const map = canvasTexture(256, (ctx) => {
    ctx.scale(1, 3.2);
    ctx.fillStyle = '#344b59';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#9bafba'; ctx.lineWidth = 3; ctx.strokeRect(8, 6, 240, 68);
    ctx.fillStyle = '#f3f5f3'; ctx.font = '700 50px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 42);
  });
  mesh(post, new THREE.PlaneGeometry(1.055, .348), new THREE.MeshBasicMaterial({map}), 0, 1.45, .042, false);
}

function makeVehicle(parent, mats, color) {
  const car = new THREE.Group();
  parent.add(car);
  const coat = surface(color, .34, .27);
  box(car, mats.black, 0, .279, -.025, 1.013, .36, 2.19, .145);
  box(car, coat, 0, .44, -.027, 1.085, .295, 2.24, .148);
  box(car, coat, 0, .565, .663, 1.013, .123, .75, .058);
  box(car, coat, 0, .565, -.837, 1.0, .122, .36, .053);
  const wide = .449;
  const roofWide = .346;
  const base = .569;
  const raised = .867;
  const front = .442;
  const rear = -.803;
  const topFront = .169;
  const topRear = -.587;
  verticalFace(car, mats.tintedGlass, [[-wide, base, front], [wide, base, front],
    [roofWide, raised, topFront], [-roofWide, raised, topFront]]);
  verticalFace(car, mats.tintedGlass, [[wide, base, rear], [-wide, base, rear],
    [-roofWide, raised, topRear], [roofWide, raised, topRear]]);
  for (const sign of [-1, 1]) {
    verticalFace(car, mats.tintedGlass, [[sign * wide, base, rear], [sign * wide, base, front],
      [sign * roofWide, raised, topFront], [sign * roofWide, raised, topRear]]);
    for (const [bottomZ, topZ] of [[front, topFront], [-.086, -.152], [rear, topRear]]) {
      pipe(car, coat, [sign * wide, base, bottomZ], [sign * roofWide, raised, topZ], .032);
    }
    box(car, coat, sign * .562, .638, .286, .217, .092, .154, .045);
    box(car, mats.headLamp, sign * .37, .474, 1.075, .205, .108, .074, .031);
    box(car, mats.tailLamp, sign * .385, .468, -1.087, .228, .101, .064, .028);
    box(car, mats.silver, sign * .55, .482, -.29, .025, .025, .112, .010);
    for (const z of [-.694, .667]) {
      const tyre = cylinder(car, mats.rubber, sign * .482, .215, z, .227, .184, 20);
      tyre.rotation.z = PI / 2;
      const wheel = cylinder(car, mats.silver, sign * .579, .215, z, .158, .020, 20);
      wheel.rotation.z = PI / 2;
      const hub = cylinder(car, mats.steel, sign * .594, .215, z, .051, .012, 12);
      hub.rotation.z = PI / 2;
      for (let i = 0; i < 5; i++) {
        const angle = 2 * PI * i / 5;
        box(car, mats.black, sign * .596, .215 + .103 * Math.cos(angle), z + .103 * Math.sin(angle),
          .013, .04, .045, .007).rotation.x = angle;
      }
    }
  }
  box(car, coat, 0, .865, -.210, .733, .102, .814, .045);
  box(car, mats.glassSeal, 0, .443, 1.099, .438, .102, .028, .015);
  box(car, mats.steel, 0, .365, 1.102, .615, .059, .037, .017);
  box(car, mats.reflector, 0, .382, -1.143, .226, .073, .027, .01);
  box(car, mats.reflector, 0, .36, 1.123, .223, .065, .022, .007);
  return car;
}

function pedestrian(parent, color, skin, mats, lane, heading) {
  const figure = new THREE.Group();
  parent.add(figure);
  const clothing = surface(color, .85);
  const trousers = surface(0x3e4651, .87);
  const complexion = surface(skin, .82);
  const hair = surface(0x3c3028, .83);
  const coat = box(figure, clothing, 0, .909, 0, .322, .524, .239, .091);
  coat.rotation.x = .023;
  const head = mesh(figure, new THREE.SphereGeometry(.129, 16, 11), complexion, 0, 1.319, .002);
  head.scale.set(.97, 1.10, .93);
  const cap = mesh(figure, new THREE.SphereGeometry(.133, 16, 8, 0, PI * 2, 0, PI * .53), hair, 0, 1.352, -.014);
  cap.scale.set(.96, 1, .94);
  cylinder(figure, complexion, 0, 1.182, -.005, .074, .135, 8);
  const limbs = {legs: [], arms: []};
  for (const sign of [-1, 1]) {
    const thigh = new THREE.Group();
    thigh.position.set(sign * .087, .663, 0);
    figure.add(thigh);
    pipe(thigh, trousers, [0, .009, 0], [0, -.33, -.015], .071, .054);
    const calf = new THREE.Group();
    calf.position.set(0, -.33, -.015);
    thigh.add(calf);
    pipe(calf, trousers, [0, .005, 0], [0, -.296, 0], .056, .042);
    box(calf, mats.black, 0, -.285, .043, .115, .085, .24, .031);
    limbs.legs.push({thigh, calf});
    const arm = new THREE.Group();
    arm.position.set(sign * .189, 1.055, -.008);
    figure.add(arm);
    pipe(arm, clothing, [0, .015, 0], [sign * .018, -.296, .073], .059, .042);
    mesh(arm, new THREE.SphereGeometry(.055, 9, 7), complexion, sign * .021, -.302, .087);
    limbs.arms.push(arm);
  }
  return { figure, limbs, lane, heading, progress: -3.27, crossing: false, phase: 0 };
}

function flatBatch(root) {
  root.updateMatrixWorld(true);
  const batches = new Map();
  const originals = new Set();
  root.traverse((object) => {
    if (!object.isMesh) return;
    const { material } = object;
    const original = object.geometry;
    const geometry = original.index ? original.toNonIndexed() : original.clone();
    geometry.applyMatrix4(object.matrixWorld);
    const key = `${material.id}:${Object.keys(geometry.attributes).sort().join(',')}:${object.castShadow}:${object.receiveShadow}`;
    if (!batches.has(key)) batches.set(key, { material, cast: object.castShadow, receive: object.receiveShadow, parts: [] });
    batches.get(key).parts.push(geometry);
    originals.add(original);
  });
  root.clear();
  for (const original of originals) original.dispose();
  for (const { material, cast, receive, parts } of batches.values()) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    if (parts.length > 1) parts.forEach(item => item.dispose());
    const object = new THREE.Mesh(geometry, material);
    object.castShadow = cast;
    object.receiveShadow = receive;
    root.add(object);
  }
}

function trafficLanes(parent, mats, secondCrossing) {
  const palettes = [[0x6593a3, 0xc3b8a2], [0xe3ded3, 0x754954], [0xb4694c, 0x5c7889], [0x476c68, 0xc1a464]];
  const lanes = [
    { signal: 'a1', dimension: 'x', dir: 1, lateral: CAR_LANE, stop: -4.85, heading: PI / 2 },
    { signal: 'a2', dimension: 'x', dir: -1, lateral: -CAR_LANE, stop: -6.52, heading: -PI / 2 },
    { signal: 'b2', dimension: 'z', dir: 1, lateral: -CAR_LANE, stop: -4.86, heading: 0 },
    { signal: 'b1', dimension: 'z', dir: -1, lateral: CAR_LANE, stop: secondCrossing ? -6.52 : -4.86, heading: PI },
  ];
  for (const [i, lane] of lanes.entries()) {
    const colors = secondCrossing && lane.signal === 'b1' ? palettes[i].slice(0, 1) : palettes[i];
    lane.cars = colors.map((color, n) => {
      const car = makeVehicle(parent, mats, color);
      flatBatch(car);
      car.rotation.y = lane.heading;
      const start = lane.stop - .22 - n * 3.32;
      return { object: car, start, progress: start, speed: 0, max: 3.35 + i * .12 + n * .15 };
    });
  }
  return lanes;
}

function moveCars(lanes, signals, dt, restart) {
  for (const lane of lanes) {
    if (restart) {
      lane.cars.forEach((car) => {
        car.progress = car.start;
        car.speed = 0;
      });
    }
    if (dt > 0) {
      lane.cars.sort((first, second) => second.progress - first.progress);
      let leader = Infinity;
      for (const car of lane.cars) {
        const waiting = signals[lane.signal] !== 'green' && car.progress <= lane.stop + .01;
        const limit = Math.min(waiting ? lane.stop : Infinity, leader - CLEARANCE);
        const remaining = Math.max(0, limit - car.progress);
        const target = Math.min(car.max, Math.sqrt(2 * 4.8 * remaining));
        car.speed += THREE.MathUtils.clamp(target - car.speed, -4.8 * dt, 3.35 * dt);
        const travel = Math.min(car.speed * dt, remaining);
        car.progress += travel;
        if (remaining <= travel) car.speed = 0;
        leader = car.progress;
      }
      for (const car of lane.cars) {
        if (car.progress > TRACK_END) {
          const rear = Math.min(...lane.cars.filter(other => other !== car).map(other => other.progress));
          car.progress = Math.min(-TRACK_END, rear - CLEARANCE);
          car.speed = 0;
        }
      }
    }
    for (const car of lane.cars) {
      car.object.visible = Math.abs(car.progress) < TRACK_END;
      car.object.position[lane.dimension] = lane.dir * car.progress;
      car.object.position[lane.dimension === 'x' ? 'z' : 'x'] = lane.lateral;
    }
  }
}

function movePeople(people, signal, dt, restart) {
  for (const person of people) {
    if (restart) {
      person.progress = -3.27;
      person.crossing = false;
      person.crossedOnGreen = false;
      person.heading = person.lane < WALK_X ? 1 : -1;
      person.phase = 0;
    }
    if (signal === 'red') person.crossedOnGreen = false;
    const mayStartCrossing = signal === 'green' && !person.crossedOnGreen;
    if (dt > 0 && (mayStartCrossing || person.crossing)) {
      person.crossing = true;
      person.progress = Math.min(3.27, person.progress + 1.37 * dt);
      person.phase += dt * 10.1;
      if (person.progress >= 3.27) {
        person.progress = -3.27;
        person.heading *= -1;
        person.crossing = false;
        person.crossedOnGreen = signal === 'green';
        person.phase = 0;
      }
    }
    const stride = Math.sin(person.phase);
    const y = Math.abs(person.progress) < HALF_ROAD ? .025 : .12;
    person.figure.position.set(person.lane, y + Math.abs(stride) * .029, person.heading * person.progress);
    person.figure.rotation.y = person.heading > 0 ? 0 : PI;
    for (let i = 0; i < 2; i++) {
      const swing = stride * (i === 0 ? 1 : -1);
      person.limbs.legs[i].thigh.rotation.x = swing * .43;
      person.limbs.legs[i].calf.rotation.x = Math.min(0, swing) * -.49;
      person.limbs.arms[i].rotation.x = -swing * .34;
    }
  }
}

function lightScene(scene) {
  scene.add(new THREE.HemisphereLight(0xe4efff, 0xb69b87, 1.48));
  const key = new THREE.DirectionalLight(0xffebda, 2.29);
  key.position.set(-7, 18, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -13;
  key.shadow.camera.right = 13;
  key.shadow.camera.top = 13;
  key.shadow.camera.bottom = -13;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 37;
  key.shadow.bias = -.001;
  key.shadow.normalBias = .045;
  key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbddefb, .65);
  fill.position.set(8, 6, -6);
  scene.add(fill);
}

function dispose(scene, extras) {
  const surfaces = new Set();
  const geometries = new Set();
  const textures = new Set(extras);
  scene.traverse((object) => {
    if (object.isMesh) geometries.add(object.geometry);
    if (object.material) surfaces.add(object.material);
    if (object.shadow?.map) object.shadow.map.dispose();
  });
  geometries.forEach((geometry) => geometry.dispose());
  surfaces.forEach((surface) => {
    if (surface.map) textures.add(surface.map);
    surface.dispose();
  });
  textures.forEach((texture) => texture.dispose());
}

export function createScene(container, { stage = 3 } = {}) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const clip = EDGE + .13;
  renderer.clippingPlanes = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]
    .map(normal => new THREE.Plane(new THREE.Vector3(...normal), clip));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', display: 'block', inset: '0', width: '100%', height: '100%' });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const singleLight = stage === 1;
  const secondCrossing = stage === 4;
  if (singleLight) {
    camera.position.set(3.05, 3.9, 8.15);
    camera.lookAt(.35, 1.41, 0);
  } else {
    camera.position.set(9.7, 17.9, 17.5);
    camera.lookAt(0, .47, 0);
  }
  camera.near = .1;
  camera.far = 68;
  camera.updateMatrixWorld();

  const mats = materials();
  const fixed = new THREE.Group();
  scene.add(fixed);
  const vehicleSignals = new Map();
  if (singleLight) {
    createSignalGround(fixed, mats);
    vehicleSignals.set('a1', trafficHead(scene, mats, 1.99, -.46, -.09));
  } else {
    createGround(fixed, mats, secondCrossing);
    surroundings(fixed, mats);
    axisPlate(fixed, mats, 'AXE A', 6.42, -3.02, .91);
    axisPlate(fixed, mats, 'AXE B', 3.07, 6.31, .12);
    for (const fixture of INTERSECTION_LIGHTS) {
      const light = secondCrossing && fixture.id === 'b1' ? { ...fixture, z: 5.2 } : fixture;
      const setHead = trafficHead(scene, mats, light.x, light.z, light.facing);
      const setNumber = signalNumber(scene, camera, light);
      vehicleSignals.set(light.id, color => {
        setHead(color);
        setNumber(color);
      });
    }
  }
  flatBatch(fixed);
  lightScene(scene);

  const cars = singleLight ? [] : trafficLanes(scene, mats, secondCrossing);
  const crossings = new Map();
  const textures = [];
  if (stage === 3 || secondCrossing) {
    const peopleMaps = { red: pedestrianTexture('red'), green: pedestrianTexture('green') };
    textures.push(...Object.values(peopleMaps));
    crossings.set('pedestrian', pedestrianCrossing(scene, camera, mats, peopleMaps, secondCrossing ? 1 : undefined));
    if (secondCrossing) crossings.set('pedestrian2', pedestrianCrossing(scene, camera, mats, peopleMaps, 2));
  }
  const bounds = new THREE.Box2();
  const extent = singleLight
    ? [[-3.8, -.52, -2.6], [-3.8, -.52, 2.6], [3.8, -.52, -2.6], [3.8, -.52, 2.6],
      [3.8, .13, -2.6], [3.8, .13, 2.6], [2.26, 3.51, -.18]]
    : [[-EDGE, -.65, -EDGE], [-EDGE, -.65, EDGE], [EDGE, -.65, -EDGE], [EDGE, -.65, EDGE],
    [-EDGE, .12, -EDGE], [-EDGE, .12, EDGE], [EDGE, .12, -EDGE], [EDGE, .12, EDGE],
    [-8.7, 2.9, -8.7], [8, 1.95, -8.7], [-8.5, 2.5, 8]];
  for (const [x, y, z] of extent) {
    const point = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    bounds.expandByPoint(new THREE.Vector2(point.x, point.y));
  }
  const size = bounds.getSize(new THREE.Vector2());
  const center = bounds.getCenter(new THREE.Vector2());
  let previousState;
  let initialized = false;
  let running = false;
  let previousElapsed = 0;

  function layout() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const aspect = width / height;
    const spanY = Math.max(size.y + .68, (size.x + .74) / aspect);
    const spanX = spanY * aspect;
    camera.left = center.x - spanX / 2;
    camera.right = center.x + spanX / 2;
    camera.top = center.y + spanY / 2;
    camera.bottom = center.y - spanY / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  function update(state = EMPTY_STATE, deltaSeconds = 0) {
    const signals = state.signals ?? EMPTY_STATE.signals;
    let changed = false;
    for (const [id, set] of vehicleSignals) {
      if (signals[id] === previousState?.[id]) continue;
      set(signals[id] ?? 'red');
      changed = true;
    }
    if (changed) previousState = { ...signals };
    const elapsed = state.elapsed ?? previousElapsed;
    const restart = !initialized || (state.running && !running) || elapsed < previousElapsed;
    const dt = !singleLight && state.running ? Math.min(Math.max(0, deltaSeconds), .055) : 0;
    moveCars(cars, signals, dt, restart);
    for (const [id, updateCrossing] of crossings) {
      const requested = secondCrossing ? state.requests?.includes(id) : state.requested;
      if (updateCrossing(signals[id] ?? 'red', state.counter, !!requested, dt, restart)) changed = true;
    }
    if (changed || restart || dt > 0) renderer.render(scene, camera);
    initialized = true;
    running = !!state.running;
    previousElapsed = elapsed;
  }

  const resizeObserver = new ResizeObserver(layout);
  container.prepend(canvas);
  resizeObserver.observe(container);
  update();
  layout();
  return {
    update,
    dispose() {
      resizeObserver.disconnect();
      dispose(scene, textures);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
