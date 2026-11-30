// The entry point marrow/challenges (design section 1.2). The attention round and its generator and
// tuning, and the placement with the resting band.
export { seedRng, nextUnit, shuffle, type Rng } from './rng';
export { inRestingBand, planPlacement, type BandInput, type BandPlacement } from './placementBand';
export { ATTENTION_TUNING, validateAttentionTuning, type AttentionTuning } from './tuning';
export { RECALL_TUNING, recallWindowsFor, validateRecallTuning, type RecallTuning, type RecallWindows } from './recallTuning';
export {
  createRecall,
  isInputOpen,
  stepRecall,
  type RecallEvent,
  type RecallInput,
  type RecallPhase,
  type RecallState,
} from './sequenceRecall';
export {
  attentionWindowsFor,
  blockProblems,
  createAttentionRound,
  currentPresentation,
  orderBlocks,
  stepAttention,
  type AttentionEvent,
  type AttentionInput,
  type AttentionPhase,
  type AttentionState,
  type AttentionWindows,
  type Mark,
  type Presentation,
} from './attention';
