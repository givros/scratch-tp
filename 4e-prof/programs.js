const firstAxis = ['a1', 'a2'];
const secondAxis = ['b1', 'b2'];
const firstPassage = 'pedestrian';
const secondPassage = 'pedestrian2';

function stack(blocks) {
  return blocks.reduceRight(
    (following, block) => following ? { ...block, next: { block: following } } : block,
    null,
  );
}

function control(type, body, { condition, otherwise } = {}) {
  const inputs = { SUBSTACK: { block: stack(body) } };
  if (condition) inputs.CONDITION = { block: condition };
  if (otherwise) inputs.SUBSTACK2 = { block: stack(otherwise) };
  return { type, inputs };
}

function wait(seconds) {
  return {
    type: 'control_wait',
    inputs: { DURATION: { shadow: { type: 'math_number', fields: { NUM: seconds } } } },
  };
}

function combine(type, left, right) {
  return {
    type,
    inputs: { OPERAND1: { block: left }, OPERAND2: { block: right } },
  };
}

function roadSignal(target, color) {
  return { type: 'junction_set_signal', fields: { AXIS: target, COLOR: color } };
}

function redSignalTest(target) {
  return { type: 'junction_signal_is', fields: { AXIS: target, COLOR: 'red' } };
}

function vehiclePhase(axis, opposite) {
  return control('control_if', [
    ...axis.map(target => roadSignal(target, 'green')),
    wait(4),
    ...axis.map(target => roadSignal(target, 'amber')),
    wait(2),
    ...axis.map(target => roadSignal(target, 'red')),
    wait(1),
  ], {
    condition: combine('operator_and', redSignalTest(opposite[0]), redSignalTest(opposite[1])),
  });
}

function counter(value) {
  return { type: 'junction_set_counter', fields: { SECONDS: value } };
}

function countdown() {
  return control('control_repeat_until', [
    wait(1),
    { type: 'junction_change_counter', fields: { DELTA: -1 } },
  ], {
    condition: { type: 'junction_counter_equals', fields: { SECONDS: 0 } },
  });
}

function pedestrianSignal(color) {
  return { type: 'junction_set_pedestrian', fields: { COLOR: color } };
}

function stageThreeCrossing() {
  return control('control_if', [
    { type: 'junction_clear_request' },
    counter(7),
    pedestrianSignal('green'),
    countdown(),
    pedestrianSignal('red'),
  ], { condition: { type: 'junction_request_pending' } });
}

function passageSignal(passage, color) {
  return { type: 'junction_set_passage', fields: { PASSAGE: passage, COLOR: color } };
}

function passageRequest(passage) {
  return { type: 'junction_passage_pending', fields: { PASSAGE: passage } };
}

function serve(passage) {
  return [
    { type: 'junction_clear_passage_request', fields: { PASSAGE: passage } },
    counter(7),
    passageSignal(passage, 'green'),
    countdown(),
    passageSignal(passage, 'red'),
    wait(1),
  ];
}

function stageFourCrossings() {
  const nextPassage = control('control_if_else', serve(firstPassage), {
    condition: { type: 'junction_first_request', fields: { PASSAGE: firstPassage } },
    otherwise: serve(secondPassage),
  });
  const hasRequests = combine('operator_or', passageRequest(firstPassage), passageRequest(secondPassage));
  return control('control_repeat_until', [nextPassage], {
    condition: { type: 'operator_not', inputs: { OPERAND: { block: hasRequests } } },
  });
}

function correctionBlocks(stage) {
  if (stage === 1) {
    return [control('control_forever', [
      { type: 'junction_set_single', fields: { COLOR: 'green' } },
      wait(4),
      { type: 'junction_set_single', fields: { COLOR: 'amber' } },
      wait(2),
      { type: 'junction_set_single', fields: { COLOR: 'red' } },
      wait(4),
    ])];
  }

  const setup = [...firstAxis, ...secondAxis].map(target => roadSignal(target, 'red'));
  const cycle = [vehiclePhase(firstAxis, secondAxis)];
  if (stage === 3) {
    setup.push(pedestrianSignal('red'), counter(0));
    cycle.push(stageThreeCrossing());
  }
  if (stage === 4) {
    setup.push(passageSignal(firstPassage, 'red'), passageSignal(secondPassage, 'red'), counter(0));
    cycle.push(stageFourCrossings());
  }
  cycle.push(vehiclePhase(secondAxis, firstAxis));
  return [...setup, control('control_forever', cycle)];
}

export function correctionWorkspace(stage) {
  if (!Number.isInteger(stage) || stage < 1 || stage > 4) throw new RangeError('Unknown correction stage.');

  const script = stack([{ type: 'event_whenflagclicked', x: 48, y: 36 }, ...correctionBlocks(stage)]);
  let nextId = 0;
  function assignIds(block) {
    block.id = `correction-${stage}-${++nextId}`;
    for (const connection of Object.values(block.inputs ?? {})) {
      if (connection.block) assignIds(connection.block);
      if (connection.shadow) assignIds(connection.shadow);
    }
    if (block.next) assignIds(block.next.block);
  }
  assignIds(script);
  return { blocks: { languageVersion: 0, blocks: [script] } };
}
