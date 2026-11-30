// An authored candidate slot in world space (garden-level design 4.1), and its reader for the content validators. Moved
// here from placeholderContent.ts when Bloom, the last placeholder stage, got its own content (bloom-garden task 4).
import type { ContentIssue } from './stageTypes';

const SLOT_FIELDS = ['x', 'y', 'depth', 'anchor'] as const;

/** One authored candidate slot in world space (design 4.1). */
export interface SlotSpec {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly anchor: number;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Reads one slot. Each field that is not a finite number adds an issue, and the slot is then null. */
export function readSlot(value: unknown, path: string, issues: ContentIssue[]): SlotSpec | null {
  if (!isRecord(value)) {
    issues.push({ path, message: `${path} must be an object` });
    return null;
  }
  let valid = true;
  for (const field of SLOT_FIELDS) {
    const number = value[field];
    if (!isFiniteNumber(number)) {
      issues.push({ path: `${path}.${field}`, message: `${path}.${field} = ${String(number)} must be a finite number` });
      valid = false;
    }
  }
  if (!valid) return null;
  return { x: value.x as number, y: value.y as number, depth: value.depth as number, anchor: value.anchor as number };
}
