// The colour reveal (art-and-theme Req 4.4; design 4.2).
import fc from 'fast-check';
import { TUNING } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import shipped from '../stages/lantern-glade/content.json';
import { createLanternGlade, stepLanternGlade, targetIdOf, type LanternState } from '../stages/lantern-glade/rules';
import { placedFor } from '../stages/lantern-glade/testPlaced';
import { revealTarget, stepReveal } from './reveal';

const content = loadLanternGlade(shipped);

function fresh(): LanternState {
  return createLanternGlade(content, placedFor(content), 'full');
}

describe('colour reveal (art-and-theme 4.4)', () => {
  it('is 0 before the first lantern and 1 once the fourth light has eased in', () => {
    let state = fresh();
    expect(revealTarget(state)).toBe(0);
    for (let index = 0; index < 4; index++) state = stepLanternGlade(state, [targetIdOf(index)], 0).state;
    state = stepLanternGlade(state, [], TUNING.uiMinLightEaseMs).state;
    expect(revealTarget(state)).toBeCloseTo(1, 9);
  });

  it('eases each quarter over the light ease, not at once', () => {
    let state = stepLanternGlade(fresh(), [targetIdOf(0)], 0).state;
    expect(revealTarget(state)).toBe(0);
    state = stepLanternGlade(state, [], TUNING.uiMinLightEaseMs / 2).state;
    const half = revealTarget(state);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(0.25);
  });

  it('never goes back, for any run of selections and time steps', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ select: fc.boolean(), dt: fc.double({ min: 0, max: 200, noNaN: true }) }), { maxLength: 60 }),
        (steps) => {
          let state = fresh();
          let reveal = 0;
          for (const step of steps) {
            state = stepLanternGlade(state, step.select ? [targetIdOf(state.next)] : [], step.dt).state;
            const next = stepReveal(reveal, state);
            expect(next).toBeGreaterThanOrEqual(reveal);
            expect(next).toBeLessThanOrEqual(1);
            reveal = next;
          }
          // Leaving the stage keeps the value (Whisper Glade keeps what was revealed).
          expect(stepReveal(reveal, null)).toBe(reveal);
        },
      ),
    );
  });
});
