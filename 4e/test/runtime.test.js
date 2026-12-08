import assert from 'node:assert/strict';
import test from 'node:test';
import { createRuntime } from '../src/runtime.js';

const signal = (target, color) => ({ type: 'setSignal', target, color });
const wait = (seconds) => ({ type: 'wait', seconds });
const setCounter = (value) => ({ type: 'setCounter', value });
const changeCounter = (value) => ({ type: 'changeCounter', value });
const requestPending = { type: 'requestPending' };
const clearRequest = { type: 'clearRequest' };
const allRed = { a1: 'red', a2: 'red', b1: 'red', b2: 'red', pedestrian: 'red' };
const axisAGreen = { ...allRed, a1: 'green', a2: 'green' };

const crossing = [
  signal('a1', 'amber'),
  signal('a2', 'amber'),
  wait(2),
  signal('a1', 'red'),
  signal('a2', 'red'),
  signal('pedestrian', 'green'),
  setCounter(7),
  {
    type: 'repeatUntil',
    condition: { type: 'counterEquals', value: 0 },
    body: [wait(1), changeCounter(-1)],
  },
  signal('pedestrian', 'red'),
  signal('a1', 'green'),
  signal('a2', 'green'),
];

const crossingProgram = [{
  event: 'start',
  body: [
    signal('a1', 'green'),
    signal('a2', 'green'),
    {
      type: 'forever',
      body: [{ type: 'waitUntil', condition: requestPending }, clearRequest, ...crossing],
    },
  ],
}];

test('all four road signals are red at startup and can be controlled independently', () => {
  const runtime = createRuntime();
  assert.deepEqual(runtime.getState().signals, allRed);
  const state = runtime.start([{
    event: 'start',
    body: [signal('a1', 'green'), wait(1), signal('a2', 'amber'), wait(1),
      signal('a1', 'red'), signal('a2', 'red'), signal('b2', 'green'), wait(1), signal('b1', 'amber')],
  }]);
  assert.deepEqual(state.signals, { ...allRed, a1: 'green' });
  assert.deepEqual(runtime.tick(1).signals, { ...allRed, a1: 'green', a2: 'amber' });
  assert.deepEqual(runtime.tick(1).signals, { ...allRed, b2: 'green' });
  assert.deepEqual(runtime.tick(1).signals, { ...allRed, b1: 'amber', b2: 'green' });
  assert.equal(runtime.getState().issue, null);
});

test('the crossing lasts exactly two seconds of amber followed by seven seconds of countdown', () => {
  const runtime = createRuntime();
  runtime.start(crossingProgram);
  assert.deepEqual(runtime.tick(10).signals, axisAGreen);
  assert.deepEqual(runtime.pressCall().signals, { ...allRed, a1: 'amber', a2: 'amber' });

  assert.deepEqual(runtime.tick(1.999).signals, { ...allRed, a1: 'amber', a2: 'amber' });
  let state = runtime.tick(0.001);
  assert.deepEqual(state.signals, { ...allRed, pedestrian: 'green' });
  assert.equal(state.counter, 7);
  for (let expected = 6; expected >= 1; expected -= 1) {
    state = runtime.tick(1);
    assert.equal(state.counter, expected);
    assert.equal(state.signals.pedestrian, 'green');
  }
  state = runtime.tick(1);
  assert.deepEqual(state.signals, axisAGreen);
  assert.equal(state.counter, 0);
  assert.equal(state.elapsed, 19);
  assert.equal(runtime.pressCall().signals.a1, 'amber');
});

test('phase changes are the same in a single large tick and in small frames', () => {
  const run = (deltas) => {
    const transitions = [];
    let previous;
    const runtime = createRuntime({ onUpdate(state) {
      const { signals, counter } = state;
      const change = [...Object.values(signals), counter].join('/');
      if (change !== previous) transitions.push([state.elapsed, change]);
      previous = change;
    } });
    runtime.start(crossingProgram);
    runtime.pressCall();
    for (const delta of deltas) runtime.tick(delta);
    return transitions;
  };
  assert.deepEqual(run([9.5]), run(Array(950).fill(0.01)));
});

test('successive call-event presses do not restart an active countdown', () => {
  const runtime = createRuntime();
  runtime.start([{ event: 'call', body: [clearRequest, ...crossing] }]);
  runtime.pressCall();
  runtime.tick(3);
  assert.equal(runtime.pressCall().counter, 6);
  assert.deepEqual(runtime.tick(6).signals, axisAGreen);
  assert.equal(runtime.pressCall().signals.a1, 'amber');
});

test('green and amber on opposite axes stop the program and turn every signal red', () => {
  const runtime = createRuntime();
  const state = runtime.start([{ event: 'start', body: [signal('a2', 'amber'), signal('b1', 'green')] }]);
  assert.equal(state.running, false);
  assert.match(state.issue, /axe A/);
  assert.deepEqual(state.signals, allRed);
});

test('pedestrians can cross only when all four road signals are red', () => {
  const runtime = createRuntime();
  let state = runtime.start([{ event: 'start', body: [signal('b2', 'amber'), signal('pedestrian', 'green')] }]);
  assert.match(state.issue, /traversée/);
  assert.deepEqual(state.signals, allRed);

  state = runtime.start([{ event: 'start', body: [signal('pedestrian', 'green'), wait(1), signal('a1', 'green')] }]);
  assert.deepEqual(state.signals, { ...allRed, pedestrian: 'green' });
  state = runtime.tick(1);
  assert.match(state.issue, /feu piéton au rouge/);
  assert.deepEqual(state.signals, allRed);
});

test('stop holds the current result until reset or a new program run', () => {
  const runtime = createRuntime();
  runtime.start(crossingProgram);
  runtime.pressCall();
  runtime.tick(4);
  const stopped = runtime.stop();
  assert.equal(stopped.running, false);
  assert.equal(stopped.counter, 5);
  assert.equal(stopped.signals.pedestrian, 'green');
  assert.deepEqual(runtime.tick(20), stopped);
  assert.deepEqual(runtime.pressCall(), stopped);

  const reset = runtime.reset();
  assert.equal(reset.elapsed, 0);
  assert.equal(reset.counter, 0);
  assert.deepEqual(reset.signals, allRed);
});

test('an empty forever loop and a wait with no matching condition yield control', () => {
  const runtime = createRuntime();
  let state = runtime.start([
    { event: 'start', body: [{ type: 'forever', body: [] }] },
    { event: 'start', body: [{ type: 'waitUntil', condition: requestPending }] },
  ]);
  assert.equal(state.running, true);
  state = runtime.tick(1);
  assert.equal(state.running, true);
  assert.equal(state.elapsed, 1);
  assert.equal(runtime.pressCall().requested, true);
});

test('two pedestrian calls are queued in arrival order with no duplicate or active call', () => {
  const updates = [];
  const runtime = createRuntime({ dualCrossing: true, onUpdate: state => updates.push(state) });
  const serve = target => ({
    type: 'if',
    condition: { type: 'firstRequest', target },
    body: [{ type: 'clearRequest', target }, signal(target, 'green'), wait(2), signal(target, 'red')],
  });
  runtime.start([{
    event: 'start',
    body: [wait(1), {
      type: 'forever',
      body: [
        {
          type: 'waitUntil',
          condition: { type: 'or', left: requestPending, right: { type: 'requestPending', target: 'pedestrian2' } },
        },
        serve('pedestrian'),
        serve('pedestrian2'),
      ],
    }],
  }]);

  const secondOnly = runtime.pressCall('pedestrian2');
  assert.deepEqual(secondOnly.requests, ['pedestrian2']);
  assert.equal(secondOnly.requested, false);
  assert.deepEqual(updates.at(-1), secondOnly);
  assert.deepEqual(runtime.pressCall('pedestrian2'), secondOnly);
  secondOnly.requests.pop();
  assert.deepEqual(runtime.pressCall().requests, ['pedestrian2', 'pedestrian']);
  assert.deepEqual(runtime.tick(1).signals, { ...allRed, pedestrian2: 'green' });
  assert.deepEqual(runtime.getState().requests, ['pedestrian']);
  assert.deepEqual(runtime.pressCall('pedestrian2').requests, ['pedestrian']);
  assert.deepEqual(runtime.tick(2).signals, { ...allRed, pedestrian: 'green', pedestrian2: 'red' });
  assert.equal(runtime.pressCall().requested, false);
  assert.deepEqual(runtime.tick(2).signals, { ...allRed, pedestrian2: 'red' });
  assert.deepEqual(runtime.pressCall('pedestrian2').signals, { ...allRed, pedestrian2: 'green' });
});

test('clearing one request leaves the other queued and resetting clears both', () => {
  const runtime = createRuntime({ dualCrossing: true });
  runtime.start([{ event: 'start', body: [wait(1), clearRequest] }]);
  runtime.pressCall();
  runtime.pressCall('pedestrian2');
  const state = runtime.tick(1);
  assert.equal(state.requested, false);
  assert.deepEqual(state.requests, ['pedestrian2']);

  const stopped = runtime.stop();
  assert.deepEqual(stopped.requests, ['pedestrian2']);
  assert.deepEqual(runtime.pressCall(), stopped);
  assert.deepEqual(runtime.reset().requests, []);
  assert.deepEqual(runtime.getState().signals, { ...allRed, pedestrian2: 'red' });
  assert(!Object.hasOwn(createRuntime().getState(), 'requests'));
});

test('the second pedestrian light conflicts with the first crossing and with road traffic', () => {
  const runtime = createRuntime({ dualCrossing: true });
  const cases = [
    { blocker: 'pedestrian', blockerColor: 'green', target: 'pedestrian2', color: 'green' },
    { blocker: 'b2', blockerColor: 'amber', target: 'pedestrian2', color: 'green' },
    { blocker: 'pedestrian2', blockerColor: 'green', target: 'a1', color: 'amber' },
  ];
  for (const conflict of cases) {
    const { blocker, blockerColor, target, color } = conflict;
    const state = runtime.start([{ event: 'start', body: [signal(blocker, blockerColor), signal(target, color)] }]);
    assert.equal(state.running, false);
    assert.deepEqual(state.signals, { ...allRed, pedestrian2: 'red' });
    assert.deepEqual(state.conflict, conflict);
  }
});
