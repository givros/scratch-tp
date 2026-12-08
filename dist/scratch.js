const ACTORS = Object.freeze({
  cube: Object.freeze({name: 'Carré', x: -145, y: -100}),
  obstacle: Object.freeze({name: 'Obstacle', x: 225, y: -102})
});
const ACTOR_KEYS = ['obstacle', 'cube'];
const FLOOR = ACTORS.cube.y;
const LEFT_EDGE = -230;
const CONDITIONS = ['ground', 'touch', 'offscreen'];

function limit(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function normalizeBlocks(blocks, depth = 0) {
  if (!Array.isArray(blocks) || depth >= 16) return [];
  const normalized = [];

  for (const block of blocks.slice(0, 120)) {
    switch (block?.kind) {
      case 'go':
        normalized.push({kind: 'go', x: limit(block.x, 0, -1000, 1000), y: limit(block.y, 0, -1000, 1000)});
        break;
      case 'changeX':
      case 'changeY':
        normalized.push({kind: block.kind, amount: limit(block.amount, 10, -480, 480)});
        break;
      case 'wait':
        normalized.push({kind: 'wait', seconds: limit(block.seconds, 0.1, 0, 60)});
        break;
      case 'say':
        normalized.push({kind: 'say', text: String(block.text ?? '').slice(0, 80)});
        break;
      case 'repeat':
        normalized.push({kind: 'repeat', times: Math.round(limit(block.times, 4, 0, 999)), body: normalizeBlocks(block.body, depth + 1)});
        break;
      case 'forever':
        normalized.push({kind: 'forever', body: normalizeBlocks(block.body, depth + 1)});
        break;
      case 'if':
      case 'until': {
        const condition = CONDITIONS.includes(block.condition) ? block.condition : 'ground';
        normalized.push({
          kind: block.kind,
          condition,
          conditionValue: limit(block.conditionValue, condition === 'offscreen' ? LEFT_EDGE : FLOOR, -10000, 10000),
          body: normalizeBlocks(block.body, depth + 1)
        });
        break;
      }
      case 'stop':
        normalized.push({kind: 'stop'});
        break;
      default:
        break;
    }
  }

  return normalized;
}

function normalizeProject(project) {
  return Object.fromEntries(ACTOR_KEYS.map(key => {
    const scripts = Array.isArray(project?.[key]) ? project[key] : [];
    return [key, scripts.filter(script => script?.event === 'flag' || script?.event === 'space')
      .slice(0, 12).map(script => ({event: script.event, blocks: normalizeBlocks(script.blocks)}))];
  }));
}

const STAGE_ART = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
<defs>
  <linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="#0c142b"/><stop offset="100%" stop-color="#24345a"/></linearGradient>
  <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 24V0h24" fill="none" stroke="#34466a" stroke-opacity=".6"/></pattern>
</defs>
<path d="M0 0h480v360H0z" fill="url(#sky)"/>
<path d="M0 0h480v296H0z" fill="url(#grid)"/>
<path d="M0 260L88 192l84 64 58-43 100 59 76-61 74 40v45H0z" fill="#1a2849"/>
<path d="M0 296h480v64H0z" fill="#111c35"/>
<path d="M0 296h480" stroke="#70d0ff" stroke-width="2"/>
<path d="M0 318h480m-480 20h480" fill="none" stroke="#253859"/>
</svg>`;
const CUBE_ART = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
<path d="M0 0h32v32H0z" fill="#49bcfd"/>
<path d="M2 2h28v28H2z" fill="#82e9fc"/>
<path d="M5 5h22v22H5z" fill="#389eef"/>
<path d="M8 11h5v5H8zm11 0h5v5h-5z" fill="#13233e"/>
<path d="M12 21h8" stroke="#13233e" stroke-width="2"/>
</svg>`;
const CUBE_FLASH_ART = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
<defs><linearGradient id="flash" x2="100%" y2="100%"><stop stop-color="#fff5b0"/><stop offset="1" stop-color="#ffaf43"/></linearGradient></defs>
<path d="M0 0h32v32H0z" fill="#ffb43c"/>
<path d="M2 2h28v28H2z" fill="#fff4a8"/>
<path d="M5 5h22v22H5z" fill="url(#flash)"/>
<path d="M3 3h7v2H5v5H3zM22 27h5v-5h2v7h-7z" fill="#fffef1"/>
<path d="M8 11h5v5H8zm11 0h5v5h-5z" fill="#13233e"/>
<path d="M12 21h8" stroke="#13233e" stroke-width="2"/>
</svg>`;
const OBSTACLE_ART = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="28" viewBox="0 0 34 28">
<path d="M0 28L17 0l17 28z" fill="#ffbc78"/>
<path d="M3 26L17 3l14 23z" fill="#ee685e"/>
<path d="M8 25l9-15 9 15z" fill="#992f53"/>
</svg>`;
const COSTUMES = {
  stage: {name: 'Circuit nocturne', art: STAGE_ART, id: 'b8340bc328ac92812d39f50f330e9c32', center: [240, 180]},
  cube: {name: 'Carré', art: CUBE_ART, id: 'da6eebf3a1c8fc1dc72e97c44db950c6', center: [16, 16]},
  obstacle: {name: 'Obstacle', art: OBSTACLE_ART, id: 'f96b8f06ace45f872026d648880acec4', center: [17, 14]}
};
const FLASH_COSTUME = {name: 'Carré éclairé', art: CUBE_FLASH_ART, id: '442903433cdfc0033df2938355e6c119', center: [16, 16]};

function serializeScripts(scripts, actor) {
  const blocks = {};
  let sequence = 0;

  function add(opcode, parent, fields = {}, inputs = {}) {
    const id = `bloc-${++sequence}`;
    blocks[id] = {opcode, next: null, parent, inputs, fields, shadow: false, topLevel: false};
    return id;
  }

  const literal = (value, inputType = 4) => [1, [inputType, String(value)]];

  function conditionBlock({condition, conditionValue}, parent) {
    if (condition === 'touch') {
      const detector = add('sensing_touchingobject', parent);
      const other = actor === 'cube' ? ACTORS.obstacle.name : ACTORS.cube.name;
      const menu = add('sensing_touchingobjectmenu', detector, {TOUCHINGOBJECTMENU: [other, null]});
      blocks[menu].shadow = true;
      blocks[detector].inputs.TOUCHINGOBJECTMENU = [1, menu];
      return detector;
    }

    const isGround = condition === 'ground';
    const comparator = add(isGround ? 'operator_equals' : 'operator_lt', parent);
    const position = add(isGround ? 'motion_yposition' : 'motion_xposition', comparator);
    blocks[comparator].inputs.OPERAND1 = [3, position, [10, '']];
    blocks[comparator].inputs.OPERAND2 = literal(conditionValue, 10);
    return comparator;
  }

  function serializeList(list, owner, root) {
    let first = null;
    let parent = owner;

    for (const command of list) {
      let id;
      switch (command.kind) {
        case 'go':
          id = add('motion_gotoxy', parent, {}, {X: literal(command.x), Y: literal(command.y)});
          break;
        case 'changeX':
          id = add('motion_changexby', parent, {}, {DX: literal(command.amount)});
          break;
        case 'changeY':
          id = add('motion_changeyby', parent, {}, {DY: literal(command.amount)});
          break;
        case 'wait':
          id = add('control_wait', parent, {}, {DURATION: literal(command.seconds, 5)});
          break;
        case 'say':
          id = add('looks_say', parent, {}, {MESSAGE: literal(command.text, 10)});
          break;
        case 'stop':
          id = add('control_stop', parent, {STOP_OPTION: ['all', null]});
          blocks[id].mutation = {tagName: 'mutation', children: [], hasnext: 'false'};
          break;
        case 'repeat':
        case 'forever':
        case 'if':
        case 'until': {
          const opcodes = {repeat: 'control_repeat', forever: 'control_forever', if: 'control_if', until: 'control_repeat_until'};
          id = add(opcodes[command.kind], parent);
          const inputs = blocks[id].inputs;
          if (command.kind === 'repeat') inputs.TIMES = literal(command.times, 6);
          if (command.kind === 'if' || command.kind === 'until') inputs.CONDITION = [2, conditionBlock(command, id)];
          const bodyStart = serializeList(command.body, id, false);
          if (bodyStart) inputs.SUBSTACK = [2, bodyStart];
          break;
        }
        default:
          continue;
      }

      if (first === null) first = id;
      if (root || parent !== owner) blocks[parent].next = id;
      parent = id;

      // These Scratch blocks cannot connect to another block below themselves.
      if (command.kind === 'stop' || command.kind === 'forever') break;
    }

    return first;
  }

  for (const [index, script] of scripts.entries()) {
    const event = script.event === 'flag' ? add('event_whenflagclicked', null)
      : add('event_whenkeypressed', null, {KEY_OPTION: ['space', null]});
    Object.assign(blocks[event], {topLevel: true, x: 36 + (index % 2) * 320, y: 42 + Math.floor(index / 2) * 430});
    serializeList(script.blocks, event, true);
  }

  return blocks;
}

function makeTarget(key, scripts, layerOrder, extraCostumes) {
  const isStage = key === 'stage';
  const costumes = [COSTUMES[key], ...extraCostumes];
  return {
    isStage,
    name: isStage ? 'Stage' : ACTORS[key].name,
    variables: {}, lists: {}, broadcasts: {}, comments: {},
    blocks: isStage ? {} : serializeScripts(scripts, key),
    currentCostume: 0,
    costumes: costumes.map(costume => ({
      name: costume.name, assetId: costume.id, md5ext: `${costume.id}.svg`, dataFormat: 'svg',
      bitmapResolution: 1, rotationCenterX: costume.center[0], rotationCenterY: costume.center[1]
    })),
    sounds: [], volume: 100, layerOrder,
    ...(isStage ? {tempo: 60, videoTransparency: 50, videoState: 'off', textToSpeechLanguage: null} : {
      visible: true, x: ACTORS[key].x, y: ACTORS[key].y, size: 100, direction: 90,
      draggable: false, rotationStyle: "don't rotate"
    })
  };
}

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function zipFiles(files) {
  const encoder = new TextEncoder();
  const localRecords = [];
  const centralRecords = [];
  let offset = 0;
  let centralSize = 0;

  for (const [filename, value] of files) {
    const name = encoder.encode(filename);
    const contents = encoder.encode(value);
    const checksum = crc32(contents);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034B50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 0x0021, true); // 1980-01-01
    local.setUint32(14, checksum, true);
    local.setUint32(18, contents.length, true);
    local.setUint32(22, contents.length, true);
    local.setUint16(26, name.length, true);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014B50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(14, 0x0021, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, contents.length, true);
    central.setUint32(24, contents.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);

    localRecords.push(local.buffer, name, contents);
    centralRecords.push(central.buffer, name);
    offset += local.byteLength + name.length + contents.length;
    centralSize += central.byteLength + name.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054B50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...localRecords, ...centralRecords, end.buffer], {type: 'application/x.scratch.sb3'});
}

export function packScratchProject({blocks = {}, states = {}, monitors = [], cubeFlash = false, includeObstacle = true} = {}) {
  const actors = includeObstacle ? ['stage', 'obstacle', 'cube'] : ['stage', 'cube'];
  const targets = actors.map((key, index) => {
    const target = makeTarget(key, [], index, key === 'cube' && cubeFlash ? [FLASH_COSTUME] : []);
    return {...target, ...states[key], blocks: blocks[key] ?? {}};
  });
  const sb3 = {
    targets, monitors, extensions: [], meta: {semver: '3.0.0', vm: '5.0.300', agent: 'Circuit Scratch'}
  };
  const costumes = Object.entries(COSTUMES).filter(([key]) => actors.includes(key)).map(([, costume]) => costume);
  if (cubeFlash) costumes.push(FLASH_COSTUME);
  const assets = costumes.map(costume => [`${costume.id}.svg`, costume.art]);
  return zipFiles([['project.json', JSON.stringify(sb3)], ...assets]);
}

export async function exportScratch(project) {
  const scripts = normalizeProject(project);
  return packScratchProject({blocks: Object.fromEntries(ACTOR_KEYS.map(key => [key, serializeScripts(scripts[key], key)]))});
}
