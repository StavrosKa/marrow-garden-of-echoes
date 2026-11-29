// The colour reveal (art-and-theme Req 4.4; design 4.2). Pure. The reveal is the lit share of the four lanterns, with the
// newest lantern's share eased by its light level, so each lantern eases the glade a quarter of the way to full colour
// over the light ease (at least 300 ms, garden-level Req 17.1). It never goes back: stepReveal keeps the largest value.
import { lightLevel, type LanternState } from '../stages/lantern-glade/rules';
import { LANTERN_COUNT } from '../stages/lantern-glade/content';

/** The reveal a lantern state asks for, 0 to 1. */
export function revealTarget(state: LanternState): number {
  if (state.next <= 0) return 0;
  const share = (state.next - 1 + lightLevel(state)) / LANTERN_COUNT;
  return Math.min(1, Math.max(0, share));
}

/** The next reveal: the previous one, or the lantern state's target when that is larger. `null` keeps the previous one. */
export function stepReveal(previous: number, state: LanternState | null): number {
  if (state === null) return previous;
  return Math.max(previous, revealTarget(state));
}
