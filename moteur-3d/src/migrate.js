import { numbers, validateScript } from './blocks.js';
import { validateGraph } from './graph-runtime.js';
import { BEHAVIORS, NODES } from './nodes.js';
import { MAX_PROJECT_BYTES } from './project.js';
import { studioBlock } from './studio-blocks.js';

const unsupported = Symbol('legacy script');

// Keep existing scripts and comments in place. Allow vertical room for the
// mouth of each loop or branch as well as for the stacks inside it.
function height(block) {
  let total = 0;
  for (; block; block = block.next?.block) {
    const rows = { studio_playerMove: 2, studio_locomotion: 3, studio_thirdPerson: 2 };
    total += 60 * (rows[block.type] ?? 1);
    for (const name of ['SUBSTACK', 'SUBSTACK2']) {
      if (block.inputs?.[name]) total += 42 + height(block.inputs[name].block);
    }
  }
  return total;
}

function convert(graph, script = {}) {
  validateGraph(graph);
  validateScript(script);
  const nodes = new Map();
  for (const node of graph.nodes) {
    nodes.set(node.id, {
      type: node.type,
      values: node.values ?? {},
      pure: BEHAVIORS[node.type].mode === 'pure',
      next: new Map(),
      inputs: new Map(),
      root: true,
    });
  }
  for (const link of graph.links) {
    const source = nodes.get(link.from);
    const target = nodes.get(link.to);
    if (link.in === 'in') {
      source.next.set(link.out, target);
      target.root = false;
    } else {
      target.inputs.set(link.in, { source, out: link.out });
      if (source.pure) source.root = false;
    }
  }

  const visited = new Set(),
    active = new Set();
  let budget = 1000;
  let waits = 0;
  function visit(node, output, previous) {
    if (!node) return;
    // Scratch nests reporters, so a shared expression can expand many times.
    // Don't duplicate a random draw or a stateful continuation at a join.
    if (--budget < 0 || active.has(node)) throw unsupported;
    if (visited.has(node) && (!node.pure || node.type.startsWith('random'))) throw unsupported;
    visited.add(node);
    active.add(node);
    const { type, next, values } = node;
    const reporters = {};
    for (const [key, { source, out }] of node.inputs) {
      if (source.pure) reporters[key] = visit(source, out);
      else if (source === previous && source.type === 'collect' && out === 'empty' && type === 'branch') {
        // The original island checks the remaining items immediately after
        // collection. Any later read of this stored result needs the old VM.
        const test = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 0 });
        test.inputs.OPERAND1.block = studioBlock('count', { kind: source.values.kind ?? NODES.collect.inputs.kind.default });
        reporters[key] = test;
      } else throw unsupported;
    }
    let block;
    if (type === 'start') {
      block = { type: 'event_whenflagclicked' };
    } else if (type === 'key' && values.key !== 'shift') {
      block = { type: 'event_whenkeypressed', fields: { KEY_OPTION: values.key ?? NODES.key.inputs.key.default } };
    } else if (type === 'jump' && previous?.type === 'playerJump') {
      block = numbers('game_jump', { HEIGHT: values.height ?? NODES.jump.inputs.height.default });
      if (reporters.height) block.inputs.HEIGHT.block = reporters.height;
    } else if (type === 'branch') {
      const condition =
        reporters.test ?? studioBlock('booleanMenu', { value: values.test ?? NODES.branch.inputs.test.default });
      const inputs = { CONDITION: { block: condition } };
      const yes = visit(next.get('yes')),
        no = visit(next.get('no'));
      if (yes) inputs.SUBSTACK = { block: yes };
      if (no) inputs.SUBSTACK2 = { block: no };
      block = { type: no ? 'control_if_else' : 'control_if', inputs };
    } else if (type === 'delay') {
      waits++;
      block = numbers('control_wait', { DURATION: values.seconds ?? NODES.delay.inputs.seconds.default });
      if (reporters.seconds) block.inputs.DURATION.block = reporters.seconds;
    } else if (type === 'sequence') {
      const before = waits;
      const first = visit(next.get('a'));
      // The second output of a sequence never waits for the first output.
      if (waits !== before && next.has('b')) throw unsupported;
      const second = visit(next.get('b'));
      block = first ?? second;
      if (first && second) {
        let tail = first;
        while (tail.next) tail = tail.next.block;
        tail.next = { block: second };
      }
      if (!block) throw unsupported;
    } else {
      if (BEHAVIORS[type].mode === 'flow' && type !== 'win' && type !== 'lose') throw unsupported;
      block = studioBlock(type, { ...values, output });
      // Keep the original literals underneath connected reporters, so pulling
      // a reporter out in Scratch reveals the user's last saved value.
      for (const [key, reporter] of Object.entries(reporters)) block.inputs[key].block = reporter;
    }
    if (next.has('out')) block.next = { block: visit(next.get('out'), undefined, node) };
    active.delete(node);
    return block;
  }

  const blocks = [...(script.blocks?.blocks ?? [])];
  let y = 30;
  for (const stack of blocks) y = Math.max(y, (stack.y ?? 0) + height(stack) + 36);
  for (const note of script.workspaceComments ?? []) y = Math.max(y, note.y + note.height + 36);
  for (const node of nodes.values()) {
    if (!node.root) continue;
    const before = waits;
    const stack = visit(node);
    // Legacy delay suspends only the continuation. A Scratch wait suspends
    // the whole stack, so a repeating hat could lose work before that wait.
    if (waits !== before && BEHAVIORS[node.type].mode === 'event' && node.type !== 'start') {
      if (node.type !== 'key' || node.next.get('out')?.type !== 'delay' || waits > before + 1) throw unsupported;
    }
    blocks.push({ ...stack, x: 28, y });
    y += height(stack) + 36;
  }
  if (visited.size !== nodes.size) throw unsupported;
  const result = { ...script, blocks: { languageVersion: 0, blocks } };
  validateScript(result);
  return result;
}

// Commit each actor atomically. Partial migration could run an action twice
// or separate a listener from the state it reads in the legacy interpreter.
export function migrateScripts(project) {
  let remaining = 0;
  const encoder = new TextEncoder();
  const bytes = (data) => encoder.encode(JSON.stringify(data)).length;
  let projectSize;
  for (const actor of project.objects) {
    if (!actor.graph?.nodes?.length && !actor.graph?.links?.length) continue;
    try {
      const script = convert(actor.graph, actor.script);
      const graph = { nodes: [], links: [] };
      // Reusing a reporter many times can expand a small old project beyond
      // the file format's manifest limit. Keep it possible to save again.
      projectSize ??= bytes(project);
      const nextSize = projectSize - bytes(actor) + bytes({ ...actor, script, graph });
      if (nextSize > MAX_PROJECT_BYTES) throw unsupported;
      projectSize = nextSize;
      Object.assign(actor, { script, graph });
    } catch (error) {
      if (error !== unsupported && !(error instanceof TypeError)) throw error;
      remaining++;
    }
  }
  return remaining;
}
