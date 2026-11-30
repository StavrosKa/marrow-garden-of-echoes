// Content of Bloom (bloom-garden design section 7.4). It replaces the placeholder content of garden-level. All of it lies on
// one layer, anchored at the arrival of the garden threshold, so it is at depth scale 1 when the player arrives:
//   areas     the drawing area candidates, largest first, as rectangles in that layer's units;
//   controls  the candidate slots of the four controls (Draw/Stop, Undo, Reset, Save), more slots than controls (steering 4);
//   copy      the copy keys of the instruction line.
// The validator never throws; loadBloom throws once with every issue, for startup (garden-level design 4.2).
import { hasCopyKey } from '../../copy/garden';
import { isFiniteNumber, isRecord } from '../shared/slots';
import type { ContentIssue, ContentResult } from '../shared/stageTypes';

/** The four control roles, so the content needs at least four slots. */
export const CONTROL_ROLES = 4;

export interface AreaSpec {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BloomCopy {
  readonly idle: string;
  readonly drawing: string;
  readonly full: string;
  readonly confirm: string;
}

export interface BloomContent {
  readonly version: 1;
  readonly id: 'bloom';
  readonly layer: { readonly depth: number; readonly anchor: number };
  readonly areas: readonly AreaSpec[];
  readonly controls: readonly { readonly x: number; readonly y: number }[];
  readonly copy: BloomCopy;
}

const COPY_FIELDS = ['idle', 'drawing', 'full', 'confirm'] as const;

/** Reads the finite number fields of an object at a path; null when one is missing. */
function readNumbers<K extends string>(value: unknown, path: string, fields: readonly K[], issues: ContentIssue[]): Record<K, number> | null {
  if (!isRecord(value)) {
    issues.push({ path, message: `${path} must be an object` });
    return null;
  }
  const out = {} as Record<K, number>;
  let valid = true;
  for (const field of fields) {
    const n = value[field];
    if (!isFiniteNumber(n)) {
      issues.push({ path: `${path}.${field}`, message: `${path}.${field} = ${String(n)} must be a finite number` });
      valid = false;
    } else {
      out[field] = n;
    }
  }
  return valid ? out : null;
}

export function validateBloom(json: unknown): ContentResult<BloomContent> {
  if (!isRecord(json)) return { ok: false, issues: [{ path: '', message: 'content must be a JSON object' }] };
  const issues: ContentIssue[] = [];
  if (json.version !== 1) issues.push({ path: 'version', message: `version = ${String(json.version)} must be 1` });
  if (json.id !== 'bloom') issues.push({ path: 'id', message: `id = ${String(json.id)} must be bloom` });

  const layer = readNumbers(json.layer, 'layer', ['depth', 'anchor'], issues);

  const areas: AreaSpec[] = [];
  if (!Array.isArray(json.areas) || json.areas.length < 1) {
    issues.push({ path: 'areas', message: 'areas must be an array of at least one rectangle' });
  } else {
    (json.areas as unknown[]).forEach((item, i) => {
      const area = readNumbers(item, `areas[${i}]`, ['x', 'y', 'w', 'h'], issues);
      if (area === null) return;
      if (area.w <= 0 || area.h <= 0) issues.push({ path: `areas[${i}]`, message: `areas[${i}] must have a positive width and height` });
      else areas.push(area);
    });
  }

  const controls: { x: number; y: number }[] = [];
  if (!Array.isArray(json.controls) || json.controls.length < CONTROL_ROLES) {
    issues.push({ path: 'controls', message: `controls must be an array of at least ${CONTROL_ROLES} slots` });
  } else {
    (json.controls as unknown[]).forEach((item, i) => {
      const slot = readNumbers(item, `controls[${i}]`, ['x', 'y'], issues);
      if (slot !== null) controls.push(slot);
    });
  }

  const copy = {} as Record<(typeof COPY_FIELDS)[number], string>;
  if (!isRecord(json.copy)) {
    issues.push({ path: 'copy', message: 'copy must be an object' });
  } else {
    for (const field of COPY_FIELDS) {
      const key = json.copy[field];
      if (typeof key !== 'string' || !hasCopyKey(key)) {
        issues.push({ path: `copy.${field}`, message: `copy.${field} = ${String(key)} must be a key of GARDEN_COPY, such as bloom.${field}` });
      } else {
        copy[field] = key;
      }
    }
  }

  if (issues.length > 0 || layer === null) return { ok: false, issues };
  return { ok: true, value: { version: 1, id: 'bloom', layer, areas, controls, copy } };
}

/** Like validateBloom, but throws once with every issue joined, for startup. */
export function loadBloom(json: unknown): BloomContent {
  const result = validateBloom(json);
  if (result.ok) return result.value;
  const lines = result.issues.map((issue) => `- ${issue.path}: ${issue.message}`);
  throw new Error(`invalid bloom content:\n${lines.join('\n')}`);
}
