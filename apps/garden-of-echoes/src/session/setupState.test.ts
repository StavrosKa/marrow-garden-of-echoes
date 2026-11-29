// The setup flow (garden-level requirements 3.1 to 3.3, 10.6; task 13.1). Pure: each test steps the flow and reads the
// screen, the mode and the effects.
import { describe, expect, it } from 'vitest';
import { INITIAL_SETUP, stepSetup, type SetupEvent, type SetupState } from './setupState';

function run(events: SetupEvent[], from: SetupState = INITIAL_SETUP) {
  let state = from;
  const effects: string[] = [];
  for (const event of events) {
    const step = stepSetup(state, event);
    state = step.state;
    effects.push(...step.effects.map((effect) => effect.kind));
  }
  return { state, effects };
}

/** A state on a given screen and mode, for the events that need one. */
function at(screen: SetupState['screen'], mode: SetupState['mode'] = 'camera'): SetupState {
  return { ...INITIAL_SETUP, screen, mode };
}

describe('the setup flow (requirements 3.1 to 3.3)', () => {
  it('3.1: the flow starts on Home', () => {
    expect(INITIAL_SETUP.screen).toBe('home');
  });

  it('3.2: Start shows the camera permission screen and starts no camera', () => {
    const { state, effects } = run([{ kind: 'start' }]);
    expect(state.screen).toBe('cameraPermission');
    expect(effects).toEqual([]);
  });

  it('3.2: the camera starts only from "Use the camera", after Start', () => {
    expect(run([{ kind: 'useCamera' }]).effects).toEqual([]);
    const { effects } = run([{ kind: 'start' }, { kind: 'useCamera' }]);
    expect(effects).toEqual(['startCamera']);
  });

  it('3.2: a granted camera goes to the hand choice', () => {
    const { state } = run([{ kind: 'start' }, { kind: 'useCamera' }, { kind: 'cameraOutcome', outcome: 'ready' }]);
    expect(state.screen).toBe('handChoice');
  });

  it('3.3: a denied camera enters simulated input at once', () => {
    const { state, effects } = run([{ kind: 'start' }, { kind: 'useCamera' }, { kind: 'cameraOutcome', outcome: 'denied' }]);
    expect(state.screen).toBe('stage');
    expect(state.mode).toBe('simulated');
    expect(state.failure).toBe('denied');
    expect(effects).toEqual(['startCamera']);
  });

  it('3.3: a missing camera enters simulated input at once', () => {
    const { state } = run([{ kind: 'start' }, { kind: 'useCamera' }, { kind: 'cameraOutcome', outcome: 'no-camera' }]);
    expect(state.screen).toBe('stage');
    expect(state.mode).toBe('simulated');
    expect(state.failure).toBe('no-camera');
  });

  it('3.3: "Try without camera" enters simulated input from every screen that offers it, and stops the camera', () => {
    for (const screen of ['cameraPermission', 'handChoice', 'calibrating', 'noUsableSlot'] as const) {
      const { state, effects } = run([{ kind: 'tryWithout' }], at(screen));
      expect(state.screen).toBe('stage');
      expect(state.mode).toBe('simulated');
      expect(effects).toEqual(['stopCamera']);
    }
  });

  it('3.3: "Try without camera" on Home enters simulated input, and requests no camera', () => {
    const { state, effects } = run([{ kind: 'tryWithout' }], at('home'));
    expect(state.screen).toBe('stage');
    expect(state.mode).toBe('simulated');
    expect(effects).toEqual(['stopCamera']);
  });

  it('3.3: "Try without camera" does nothing on the simulated stage', () => {
    expect(run([{ kind: 'tryWithout' }], at('stage', 'simulated')).effects).toEqual([]);
  });

  it('3.2: the hand choice starts calibration with the chosen hand', () => {
    const { state, effects } = run([{ kind: 'handChosen', hand: 'both' }], at('handChoice'));
    expect(state.screen).toBe('calibrating');
    expect(effects).toEqual(['beginCalibration']);
  });

  it('13.2: calibration hands over to the stage in camera mode, with no effect (the stage places from the calibrated reach)', () => {
    const { state, effects } = run([{ kind: 'calibrated' }], at('calibrating'));
    expect(state.screen).toBe('stage');
    expect(state.mode).toBe('camera');
    expect(effects).toEqual([]);
  });

  it('10.6: a stage with no usable slot shows the no-usable-slot screen', () => {
    expect(run([{ kind: 'noSlot' }], at('stage')).state.screen).toBe('noUsableSlot');
  });

  it('10.6: in simulated input, Retry starts the stage again', () => {
    const { state, effects } = run([{ kind: 'retryCalibration' }], at('noUsableSlot', 'simulated'));
    expect(state.screen).toBe('stage');
    expect(effects).toEqual([]);
  });

  it('10.6: in camera mode, Retry starts calibration again through retryCalibration', () => {
    const { state, effects } = run([{ kind: 'retryCalibration' }], at('noUsableSlot'));
    expect(state.screen).toBe('calibrating');
    expect(effects).toEqual(['retryCalibration']);
  });

  it('10.6: "Try without camera" on the no-usable-slot screen enters simulated input and stops the camera', () => {
    const { state, effects } = run([{ kind: 'tryWithout' }], at('noUsableSlot'));
    expect(state.mode).toBe('simulated');
    expect(effects).toEqual(['stopCamera']);
  });

  it('13.3: Recalibrate in camera mode runs calibration again, and only from the stage', () => {
    expect(run([{ kind: 'recalibrate' }], at('stage')).effects).toEqual(['retryCalibration']);
    expect(run([{ kind: 'recalibrate' }], at('stage')).state.screen).toBe('calibrating');
    expect(run([{ kind: 'recalibrate' }], at('stage', 'simulated')).effects).toEqual([]);
    expect(run([{ kind: 'recalibrate' }], at('calibrating')).state.screen).toBe('calibrating');
  });

  it('13.3: Recover on the tracking overlay restarts the camera, and a ready outcome keeps the stage', () => {
    const recovering = run([{ kind: 'recover' }], at('stage'));
    expect(recovering.effects).toEqual(['recoverCamera']);
    expect(recovering.state.recovering).toBe(true);
    const back = run([{ kind: 'cameraOutcome', outcome: 'ready' }], recovering.state);
    expect(back.state.screen).toBe('stage');
    expect(back.state.recovering).toBe(false);
  });

  it('13.3: a Recover that fails enters simulated input and stops the camera', () => {
    const recovering = run([{ kind: 'recover' }], at('stage'));
    const failed = run([{ kind: 'cameraOutcome', outcome: 'no-camera' }], recovering.state);
    expect(failed.state.mode).toBe('simulated');
    expect(failed.effects).toEqual(['stopCamera']);
  });

  it('Exit goes to Home and stops the camera (Req 24.5)', () => {
    const { state, effects } = run([{ kind: 'exit' }], at('stage'));
    expect(state).toEqual(INITIAL_SETUP);
    expect(effects).toEqual(['stopCamera']);
  });

  it('an event that does not apply to the screen changes nothing', () => {
    const before = at('home');
    expect(stepSetup(before, { kind: 'handChosen', hand: 'right' })).toEqual({ state: before, effects: [] });
    expect(stepSetup(before, { kind: 'noSlot' }).state).toBe(before);
    expect(stepSetup(before, { kind: 'cameraOutcome', outcome: 'ready' }).state).toBe(before);
  });
});
