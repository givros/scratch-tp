import * as T from 'three';
import { effectDefaults, hourAt } from './atmosphere.js';
import { specFor } from './catalog.js';
import { seeded } from './shapes.js';

const clamp = T.MathUtils.clamp;
const tau = 2 * Math.PI;
// Reuse the game's original cloud texture. Grade it on the GPU rather than
// redrawing a large canvas at each simulated minute.
function skyLayer(scene, texture) {
  const uniforms = {
    picture: { value: texture },
    day: { value: 1 },
    aspect: { value: 1 },
    dusk: { value: 0 },
    storm: { value: 0 },
  };
  const layer = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms,
      vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      uniform sampler2D picture;
      uniform float day, dusk, storm, aspect;
      float hash(vec2 p) {
        vec3 p3 = fract(p.xyx * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      void main() {
        vec3 clouds = texture2D(picture, coord).rgb;
        vec2 cell = coord * vec2(52., 34.);
        float seed = hash(floor(cell));
        vec2 point = fract(cell) - vec2(.15 + seed * .7, .15 + .7 * fract(seed * 13.));
        float star = (1. - smoothstep(.015, .048, length(point))) * step(seed, .16);
        vec3 night = mix(vec3(.066,.075,.29), vec3(.005,.007,.055), coord.y);
        night += clouds * vec3(.033,.035,.075) + vec3(star * .85);
        vec2 moon = (coord - vec2(.765,.788)) * vec2(aspect,1.);
        float glow = exp(-12. * length(moon));
        float disk = 1. - smoothstep(.042,.046,length(moon));
        float shade = smoothstep(.046,.052,length(moon - vec2(.021,.016)));
        night += vec3(.22,.30,.42)*glow + vec3(.81,.8,.65) * disk * shade;
        vec3 sunset = mix(vec3(1.,.32,.14), vec3(.13,.057,.36), coord.y) + clouds * vec3(.31,.17,.13);
        vec3 sky = mix(mix(night, clouds, day), sunset, dusk);
        vec3 grey = vec3(.16,.23,.33) * (.25 + .75 * day) * (.44 + clouds.r);
        gl_FragColor = vec4(mix(sky, grey, storm), 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  layer.frustumCulled = false;
  layer.renderOrder = -1000;
  scene.add(layer);
  return layer;
}

// A single, reusable batch of camera-facing quads. Their centres are in world
// coordinates so drops, sparks and trails respect depth, zoom and occlusion.
const LIMIT = 2304;
const PUFF = 0,
  STAR = 1,
  SPARK = 2,
  RING = 3,
  FLAKE = 4;
function makeBatch(scene) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  function buffer(name, count) {
    const attr = new T.InstancedBufferAttribute(new Float32Array(count * LIMIT), count);
    attr.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, attr);
    return attr;
  }
  const pos = buffer('centre', 3),
    shape = buffer('shape', 4),
    tint = buffer('tint', 4);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 centre;
      attribute vec4 shape, tint;
      varying vec2 uv0;
      varying vec4 colour;
      varying float kind;
      void main() {
        uv0 = position.xy;
        colour = tint;
        kind = shape.z;
        vec4 v = modelViewMatrix * vec4(centre, 1.);
        float s = sin(shape.w), c = cos(shape.w);
        v.xy += mat2(c,s,-s,c) * (shape.xy * uv0);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec2 uv0;
      varying vec4 colour;
      varying float kind;
      void main(){
        float r = length(uv0);
        vec3 rgb = colour.rgb;
        float a;
        if(kind < .5) {
          float shade = clamp(.72 + .26 * uv0.y - .17 * uv0.x,0.,1.);
          rgb = rgb * shade + .14 * shade * shade;
          a = 1. - smoothstep(.61,1.,r);
        } else if (kind < 1.5) {
          vec2 shape = sqrt(abs(uv0));
          a = 1. - smoothstep(.96,1.08,shape.x + shape.y);
          rgb = mix(rgb, vec3(1.), 1. - smoothstep(.03,.24,r));
          a += .19 * (1. - smoothstep(0.,1.,r));
        } else if (kind < 2.5) {
          a = 1. - smoothstep(.59,1.,r);
          rgb = mix(rgb,vec3(1.),.8 * (1. - smoothstep(0.,.58,r)));
        } else if (kind < 3.5) {
          a = smoothstep(.75,.89,r) * (1. - smoothstep(.91,1.,r));
        } else {
          a = 1. - smoothstep(.37,1.,r);
        }
        gl_FragColor=vec4(rgb,clamp(a,0.,1.)*colour.a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
  let count = 0;
  return {
    add(x, y, z, w, h, kind, angle, c, alpha) {
      if (count === LIMIT || alpha <= 0) return;
      pos.setXYZ(count, x, y, z);
      shape.setXYZW(count, w, h, kind, angle);
      tint.setXYZW(count, c.r, c.g, c.b, alpha);
      count++;
    },
    finish() {
      mesh.visible = count > 0;
      geometry.instanceCount = count;
      if (count)
        for (const attr of [pos, shape, tint]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, count * attr.itemSize);
          attr.needsUpdate = true;
        }
      count = 0;
    },
  };
}

const white = new T.Color(0xffffff),
  rain = new T.Color(0xc8eaff);
const weatherSeeds = (() => {
  const rand = seeded(1539);
  return Array.from({ length: 460 }, () => [rand() - 0.5, rand(), rand() - 0.5, rand()]);
})();
const center = new T.Vector3(),
  ahead = new T.Vector3();
function precipitation(batch, camera, scale, chasing, weather, time) {
  const snow = weather === 'snow';
  const distance = chasing ? 5 : camera.isOrthographicCamera ? 36 * Math.max(1, scale) : camera.position.length();
  const height = camera.isOrthographicCamera
    ? (camera.top - camera.bottom) / camera.zoom
    : (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom;
  const span = Math.max(4, height * 1.65);
  center.copy(camera.position).addScaledVector(camera.getWorldDirection(ahead), distance);
  const radius = span * (snow ? 0.0039 : 0.001);
  for (const [x, y, z, s] of weatherSeeds) {
    const phase = ((snow ? 0.13 : 0.67) * time * (0.75 + s * 0.45) + y) % 1;
    const left = snow ? 0.028 * Math.cos(s * tau + time * 1.4) : -0.14 * phase;
    const size = radius * (0.5 + s);
    batch.add(
      center.x + (x + left) * span * 1.65,
      center.y + (0.58 - phase) * span,
      center.z + z * span * 1.65,
      size,
      snow ? size : size * 13,
      FLAKE,
      snow ? 0 : -0.18,
      snow ? white : rain,
      0.75 * Math.min(1, phase * 9, (1 - phase) * 9),
    );
  }
}

function particles() {
  const random = seeded(394);
  const motes = [],
    sources = new Map(),
    trails = new Map(),
    bright = new T.Color(0xffe478);
  function emit(type, config, source, last, amount = 1) {
    if (motes.length >= 1800) return;
    const size = config.size / 100;
    const color = new T.Color(config.color);
    const smoke = type === 'smoke',
      burst = type === 'explosion',
      trail = type === 'trail';
    const count = Math.ceil((burst ? 56 : smoke ? 17 : trail ? 8 : 32) * config.density * 0.01 * amount);
    if (burst)
      motes.push({
        ...source,
        kind: RING,
        age: 0,
        life: config.duration * 0.66,
        color,
        size: size * 2.35,
        vx: 0,
        vy: 0,
        vz: 0,
        angle: 0,
      });
    for (let i = 0; i < count && motes.length < 1800; i++) {
      const t = last ? i / count : 0;
      const radius = size * (smoke ? 0.39 : trail ? 0.11 : 0.18) * random();
      const direction = random() * tau;
      const puff = smoke || (burst && i % 5 === 0);
      const kind = puff ? PUFF : trail || (burst && i % 4) ? SPARK : STAR;
      const speed = size * (0.45 + random()) * (puff ? 0.46 : trail ? 0.3 : burst ? 2.5 : 1.5);
      const n = random();
      motes.push({
        x: source.x + Math.sin(direction) * radius + (last ? t * (last.x - source.x) : 0),
        y: source.y + radius + (last ? t * (last.y - source.y) : 0),
        z: source.z + Math.cos(direction) * radius + (last ? t * (last.z - source.z) : 0),
        kind,
        age: 0,
        life: config.duration * (0.53 + 0.47 * random()),
        size: size * (0.5 + 0.7 * n) * (puff ? 0.64 : kind === STAR ? 0.37 : trail ? 0.21 : 0.17),
        angle: direction,
        vx: Math.sin(direction) * speed,
        vz: Math.cos(direction) * speed,
        vy: size * (smoke ? 2 + random() * 1.8 : trail ? 0.21 * random() : 0.75 + random() * 4),
        color: burst && i % 3 === 0 ? bright : color,
      });
    }
  }
  return {
    reset() {
      motes.length = 0;
      sources.clear();
      trails.clear();
    },
    get active() {
      return motes.length > 0 || sources.size > 0 || trails.size > 0;
    },
    draw(batch, runtime, actors, settings, time, dt) {
      function spawn(type, entry, position, oneShot) {
        const config = settings?.effects?.[type] ?? effectDefaults[type];
        const o = entry?.object;
        const height = o ? clamp(specFor(o).height * o.scale * 0.45, 0.12, 2.4) : 0.6;
        const source = { x: position.x, y: position.y + height, z: position.z };
        if (oneShot && type !== 'trail') {
          emit(type, config, source, null);
          return;
        }
        if (!o?.visible) return;
        const tracking = oneShot ? trails : sources;
        let old = tracking.get(o.id);
        if (!old || old.type !== type) {
          old = { ...source, type, next: time };
          tracking.set(o.id, old);
        }
        if (oneShot === 'start') old.until = time + config.duration;
        if (time + 1e-6 < old.next) return;
        const gap = Math.hypot(source.x - old.x, source.y - old.y, source.z - old.z);
        const interval = type === 'trail' ? 0.022 : type === 'explosion' ? config.duration : 0.11;
        if (type !== 'trail' || gap > 0.01)
          emit(type, config, source, gap > 3 ? null : old, type === 'explosion' ? 1 : type === 'trail' ? 0.55 : 0.18);
        Object.assign(old, source, { next: time + interval });
      }
      for (const burst of runtime?.bursts ?? []) spawn(burst.effect, actors.get(burst.id), burst, 'start');
      if (runtime?.bursts) runtime.bursts.length = 0;
      for (const id of sources.keys()) {
        const o = actors.get(id)?.object;
        if (!o?.visible || !o.loopEffect) sources.delete(id);
      }
      for (const [id, trail] of trails) {
        const entry = actors.get(id);
        if (!entry?.object.visible || trail.until <= time) trails.delete(id);
        else if (entry.object.loopEffect !== 'trail') spawn('trail', entry, entry.pose ?? entry.object, 'follow');
      }
      for (const entry of actors.values()) {
        const type = entry.object.loopEffect;
        if (type) spawn(type, entry, entry.pose ?? entry.object, false);
      }
      let alive = 0;
      for (const p of motes) {
        const t = p.age / p.life;
        if (t >= 1) continue;
        motes[alive++] = p;
        const puff = p.kind === PUFF,
          ring = p.kind === RING;
        const r = p.size * (puff ? 0.35 + t : ring ? Math.sqrt(t) : 1 - t * t);
        const k = puff ? t : t * (1.6 - 0.6 * t);
        const fall = puff || ring ? 0 : t * t * Math.min(7, p.vy * 1.4);
        batch.add(
          p.x + p.vx * k,
          p.y + p.vy * t - fall,
          p.z + p.vz * k,
          r,
          ring ? r * 0.53 : r,
          p.kind,
          ring ? 0 : p.angle + t * 2,
          p.color,
          (puff ? 0.66 : 1) * (1 - t ** 3),
        );
        p.age += dt;
      }
      motes.length = alive;
    },
  };
}

export function createAir(scene, sun, texture) {
  const hemisphere = scene.children.find((o) => o.isHemisphereLight);
  const original = hemisphere.color.clone(),
    cool = new T.Color(0x8999ff),
    warm = new T.Color(0xff9a5c);
  const tint = new T.Color(),
    fog = new T.Fog(0xffffff, 1, 5);
  const effects = particles();
  const lights = [],
    fixtures = [];
  // Keep the nearest lamps lit when following the player on a long route.
  // More point lights would multiply every material's shading cost.
  const bulb = new T.Vector3(),
    lantern = new T.Color(0xffcb78);
  function lamps(actors, power, focus) {
    let count = 0;
    fixtures.length = 0;
    if (power > 0)
      for (const entry of actors.values()) if (entry.kind === 'lamp' && entry.root.visible) fixtures.push(entry.root);
    if (focus && fixtures.length > 4)
      fixtures.sort((a, b) => a.position.distanceToSquared(focus) - b.position.distanceToSquared(focus));
    for (const root of fixtures) {
      const scale = root.scale.x;
      bulb.set(0, 2.24, 0).multiplyScalar(scale).applyQuaternion(root.quaternion).add(root.position);
      batch ??= makeBatch(scene);
      batch.add(bulb.x, bulb.y, bulb.z, 0.96 * scale, 0.96 * scale, FLAKE, 0, lantern, 0.25 * power);
      if (count === 4) continue;
      if (!lights[count]) {
        const light = new T.PointLight(0xffc767);
        lights.push(light);
        scene.add(light);
      }
      const light = lights[count++];
      light.visible = true;
      light.position.copy(bulb);
      light.intensity = 14 * power * scale ** 2;
      light.distance = 5.7 * scale;
    }
    fixtures.length = 0;
    for (let i = count; i < lights.length; i++) lights[i].visible = false;
  }
  let current,
    sky,
    batch,
    lastTime = 0;
  function reset() {
    current = null;
    effects.reset();
    lastTime = 0;
    scene.fog = null;
    if (sky) sky.visible = false;
    for (const light of lights) light.visible = false;
    sun.position.set(-6, 13, 6).multiplyScalar(sun.shadow.camera.right / 10);
    if (batch) batch.finish();
    hemisphere.color.copy(original);
    hemisphere.intensity = 1.84;
  }
  function draw({ camera, actors, runtime, settings, time, mapScale, chasing }) {
    if (current !== runtime) {
      reset();
      current = runtime;
    }
    const emitting = effects.active || runtime?.bursts?.length || runtime?.objects.some((o) => o.loopEffect);
    if (!settings && !emitting) {
      // The first burst can come many minutes after play starts. Idle time
      // belongs to the game clock, not the lifetime of those new particles.
      lastTime = time;
      return;
    }
    const hour = hourAt(settings, runtime?.elapsed ?? 0);
    const altitude = -Math.cos((hour * Math.PI) / 12);
    const day = T.MathUtils.smoothstep(altitude, -0.42, 0.42);
    const dusk = 1 - T.MathUtils.smoothstep(Math.abs(altitude), 0, 0.41);
    const storm = { rain: 0.92, snow: 0.53, cloudy: 0.76 }[settings?.weather] ?? 0;
    if (day !== 1 || storm || dusk) sky ??= skyLayer(scene, texture);
    if (sky) {
      sky.visible = (day !== 1 || storm > 0 || dusk > 0) && (!runtime || runtime.light.sky === '#61bafa');
      sky.material.uniforms.day.value = day;
      sky.material.uniforms.aspect.value = camera.aspect ?? camera.right / camera.top;
      if (scene.background?.isTexture) sky.material.uniforms.picture.value = scene.background;
      sky.material.uniforms.dusk.value = dusk;
      sky.material.uniforms.storm.value = storm;
    }
    const intensity = (settings?.light ?? 100) / 100;
    const angle = ((hour - 12) * Math.PI) / 12;
    const orbit = Math.sin(angle),
      high = Math.cos(angle);
    const span = sun.shadow.camera.right / 10;
    sun.position.set(-6 * high + 11 * orbit, 7 + 6 * high * high, 6).multiplyScalar(span);
    lamps(actors, ((1 - day) * (settings?.lamps ?? 100)) / 100, actors.get(runtime?.camera?.target)?.root.position);
    sun.intensity *= intensity * (0.26 + 0.74 * day) * (1 - 0.55 * storm);
    sun.color
      .lerp(cool, 1 - day)
      .lerp(warm, dusk)
      .multiply(tint.set(settings?.tint ?? '#ffffff'));
    hemisphere.color
      .copy(original)
      .lerp(cool, 1 - day)
      .lerp(warm, 0.55 * dusk);
    hemisphere.intensity = (0.62 + 1.22 * day) * (1 - 0.25 * storm) * (0.5 + 0.5 * intensity);
    if (settings?.fog) {
      const d = chasing ? 5 : camera.isOrthographicCamera ? 36 * Math.max(1, mapScale) : camera.position.length();
      const scale = chasing ? 0.8 : mapScale;
      const amount = settings.fog / 100;
      fog.color
        .set(0x262a65)
        .lerp(tint.set(0xd0e7f2), day)
        .lerp(warm, dusk * 0.66);
      fog.near = Math.max(0.05, d - (2 + 4 * amount) * scale);
      fog.far = d + (scale * (21 - 16 * amount)) / amount;
      scene.fog = fog;
    } else scene.fog = null;
    const raining = settings?.weather === 'rain' || settings?.weather === 'snow';
    if (raining || emitting) batch ??= makeBatch(scene);
    if (batch) {
      if (raining) precipitation(batch, camera, mapScale, chasing, settings.weather, time);
      if (emitting) effects.draw(batch, runtime, actors, settings, time, Math.max(0, time - lastTime));
      batch.finish();
    }
    lastTime = time;
  }
  return { draw, reset };
}
