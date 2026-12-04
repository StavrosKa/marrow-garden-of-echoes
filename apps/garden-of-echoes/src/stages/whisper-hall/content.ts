// Content of whisper-hall (hall-level design 4.1, 4.2; requirements 1.2, 3.4, 5.2, 6.1, 8.1, 9.1, 9.3, 12). The content
// holds the door slot, the three echo objects (stem, note, shape mark), the candidate slots of the echo targets, the
// round lengths, the candles and the copy keys. It holds no text: each line is a copy key that GARDEN_COPY must contain.
// The validator never throws.
import { RECALL_TUNING } from 'marrow/challenges';
import { PENTATONIC_NOTES, type NoteName } from '../../audio/pentatonic';
import { hasCopyKey } from '../../copy/garden';
import { readSlot, type SlotSpec } from '../shared/slots';
import type { ContentIssue, ContentResult } from '../shared/stageTypes';

const STAGE_ID = 'whisper-hall';
const VERSION = 2;
/** Three echo objects (Req 5.1). */
const OBJECT_COUNT = 3;
/** Two rounds (Req 6.1). */
const ROUND_COUNT = 2;
/** The echo targets and the replay target are shown at once, so the candidates must outnumber them (Req 5.2). */
const SHOWN_TARGETS = OBJECT_COUNT + 1;
const MIN_ECHO_SLOTS = SHOWN_TARGETS + 2;
/** The pentatonic notes a hall note may take (the C major pentatonic scale, hall-level design 2.8). */
export const KNOWN_NOTES: readonly string[] = PENTATONIC_NOTES;
/** The shape marks of the echo objects: the signal that is not colour (Req 9.3). */
export const MARKS = ['ring', 'diamond', 'triangle'] as const;
export type EchoMark = (typeof MARKS)[number];
const COPY_FIELDS = ['watch', 'yourTurn', 'mistake', 'replay'] as const;

export interface EchoObject {
  /** The stem is the item id of the round and the id of the target. */
  readonly stem: string;
  readonly note: NoteName;
  readonly mark: EchoMark;
}

export interface HallCopy {
  readonly watch: string;
  readonly yourTurn: string;
  readonly mistake: string;
  readonly replay: string;
}

export interface WhisperHallContent {
  readonly version: 2;
  readonly id: 'whisper-hall';
  /** The first target in front of the hall: the centre of the stone arch among the far trees (owner, 2026-12-04). */
  readonly arch: { readonly slot: SlotSpec; readonly copy: string };
  /** The second target: the handle of the door, which stands at the arch once the arch is done. */
  readonly door: { readonly slot: SlotSpec; readonly copy: string };
  readonly echoes: { readonly objects: readonly EchoObject[]; readonly slots: readonly SlotSpec[] };
  /** The length of each round's sequence (Req 6.1). */
  readonly rounds: readonly number[];
  readonly candles: { readonly perRound: number; readonly slots: readonly SlotSpec[] };
  readonly copy: HallCopy;
}

/** Every copy key the stage uses: the arch and door lines and the four hall lines. */
export function copyKeysOf(content: WhisperHallContent): string[] {
  return [content.arch.copy, content.door.copy, content.copy.watch, content.copy.yourTurn, content.copy.mistake, content.copy.replay];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCopyKey(value: unknown, path: string, issues: ContentIssue[]): string | null {
  if (typeof value === 'string' && hasCopyKey(value)) return value;
  issues.push({ path, message: `${path} = ${String(value)} must be a key of GARDEN_COPY` });
  return null;
}

function readDoor(value: unknown, path: 'arch' | 'door', issues: ContentIssue[]): WhisperHallContent['door'] | null {
  if (!isRecord(value)) {
    issues.push({ path, message: `${path} must be an object with a slot and a copy key` });
    return null;
  }
  const slot = readSlot(value.slot, `${path}.slot`, issues);
  const copy = readCopyKey(value.copy, `${path}.copy`, issues);
  return slot !== null && copy !== null ? { slot, copy } : null;
}

function readObjects(value: unknown, issues: ContentIssue[]): EchoObject[] | null {
  if (!Array.isArray(value) || value.length !== OBJECT_COUNT) {
    issues.push({ path: 'echoes.objects', message: `echoes.objects must be an array of ${OBJECT_COUNT} objects` });
    return null;
  }
  const objects: EchoObject[] = [];
  let valid = true;
  value.forEach((item: unknown, index: number) => {
    const at = `echoes.objects[${index}]`;
    if (!isRecord(item)) {
      issues.push({ path: at, message: `${at} must be an object` });
      valid = false;
      return;
    }
    const { stem, note, mark } = item;
    let itemValid = true;
    if (typeof stem !== 'string' || stem === '') {
      issues.push({ path: `${at}.stem`, message: `${at}.stem must be a non-empty string` });
      itemValid = false;
    }
    if (typeof note !== 'string' || !KNOWN_NOTES.includes(note)) {
      issues.push({ path: `${at}.note`, message: `${at}.note = ${String(note)} must be one of ${KNOWN_NOTES.join(', ')}` });
      itemValid = false;
    }
    if (!(MARKS as readonly unknown[]).includes(mark)) {
      issues.push({ path: `${at}.mark`, message: `${at}.mark = ${String(mark)} must be one of ${MARKS.join(', ')}` });
      itemValid = false;
    }
    if (itemValid) objects.push({ stem: stem as string, note: note as NoteName, mark: mark as EchoMark });
    else valid = false;
  });
  if (!valid) return null;
  for (const field of ['stem', 'note', 'mark'] as const) {
    const values = objects.map((object) => object[field]);
    if (new Set(values).size !== values.length) {
      issues.push({ path: 'echoes.objects', message: `the echo objects must have different ${field} values (Req 9.1, 9.3)` });
      valid = false;
    }
  }
  return valid ? objects : null;
}

function readSlotList(value: unknown, path: string, min: number, issues: ContentIssue[]): SlotSpec[] | null {
  if (!Array.isArray(value)) {
    issues.push({ path, message: `${path} must be an array` });
    return null;
  }
  if (value.length < min) issues.push({ path, message: `${path} has ${value.length} slots; the stage needs at least ${min}` });
  const slots: SlotSpec[] = [];
  value.forEach((item: unknown, index: number) => {
    const slot = readSlot(item, `${path}[${index}]`, issues);
    if (slot !== null) slots.push(slot);
  });
  return slots.length === value.length && value.length >= min ? slots : null;
}

function readRounds(value: unknown, objectCount: number, issues: ContentIssue[]): number[] | null {
  const ok =
    Array.isArray(value) &&
    value.length === ROUND_COUNT &&
    value.every((length) => Number.isInteger(length) && length >= RECALL_TUNING.minLength && length <= objectCount);
  if (!ok) {
    issues.push({
      path: 'rounds',
      message: `rounds must list ${ROUND_COUNT} whole lengths, each from ${RECALL_TUNING.minLength} to ${objectCount} (the items of a sequence are distinct)`,
    });
    return null;
  }
  const rounds = value as number[];
  if (rounds.some((length, index) => index > 0 && length < (rounds[index - 1] ?? length))) {
    issues.push({ path: 'rounds', message: 'rounds must not get shorter from one round to the next' });
    return null;
  }
  return rounds;
}

function readCandles(value: unknown, roundCount: number, issues: ContentIssue[]): WhisperHallContent['candles'] | null {
  if (!isRecord(value)) {
    issues.push({ path: 'candles', message: 'candles must be an object with perRound and slots' });
    return null;
  }
  const perRound = value.perRound;
  if (!(typeof perRound === 'number' && Number.isInteger(perRound) && perRound >= 1)) {
    issues.push({ path: 'candles.perRound', message: `candles.perRound = ${String(perRound)} must be a whole number of at least 1` });
    return null;
  }
  const slots = readSlotList(value.slots, 'candles.slots', 1, issues);
  if (slots === null) return null;
  if (slots.length !== roundCount * perRound) {
    issues.push({
      path: 'candles.slots',
      message: `candles.slots has ${slots.length} slots; ${roundCount} rounds of ${perRound} candles need ${roundCount * perRound} (Req 8.1)`,
    });
    return null;
  }
  return { perRound, slots };
}

function readCopy(value: unknown, issues: ContentIssue[]): HallCopy | null {
  if (!isRecord(value)) {
    issues.push({ path: 'copy', message: 'copy must be an object with watch, yourTurn, mistake and replay' });
    return null;
  }
  const keys = COPY_FIELDS.map((field) => readCopyKey(value[field], `copy.${field}`, issues));
  const [watch, yourTurn, mistake, replay] = keys;
  if (watch == null || yourTurn == null || mistake == null || replay == null) return null;
  return { watch, yourTurn, mistake, replay };
}

/** Checks whisper-hall content (design 4.2). It never throws. */
export function validateWhisperHall(json: unknown): ContentResult<WhisperHallContent> {
  if (!isRecord(json)) return { ok: false, issues: [{ path: '', message: 'content must be a JSON object' }] };
  const issues: ContentIssue[] = [];
  if (json.version !== VERSION) issues.push({ path: 'version', message: `version = ${String(json.version)} must be ${VERSION}` });
  if (json.id !== STAGE_ID) issues.push({ path: 'id', message: `id = ${String(json.id)} must be ${STAGE_ID}` });
  const arch = readDoor(json.arch, 'arch', issues);
  const door = readDoor(json.door, 'door', issues);
  const echoes = isRecord(json.echoes) ? json.echoes : null;
  if (echoes === null) issues.push({ path: 'echoes', message: 'echoes must be an object with objects and slots' });
  const objects = echoes === null ? null : readObjects(echoes.objects, issues);
  const slots = echoes === null ? null : readSlotList(echoes.slots, 'echoes.slots', MIN_ECHO_SLOTS, issues);
  const rounds = readRounds(json.rounds, objects?.length ?? OBJECT_COUNT, issues);
  const candles = readCandles(json.candles, rounds?.length ?? ROUND_COUNT, issues);
  const copy = readCopy(json.copy, issues);
  if (issues.length > 0 || arch === null || door === null || objects === null || slots === null || rounds === null || candles === null || copy === null) {
    return { ok: false, issues };
  }
  return { ok: true, value: { version: VERSION, id: STAGE_ID, arch, door, echoes: { objects, slots }, rounds, candles, copy } };
}

/** Like validateWhisperHall, but throws once with every issue joined, for startup (design 4.2). */
export function loadWhisperHall(json: unknown): WhisperHallContent {
  const result = validateWhisperHall(json);
  if (result.ok) return result.value;
  const lines = result.issues.map((issue) => `- ${issue.path}: ${issue.message}`);
  throw new Error(`invalid ${STAGE_ID} content:\n${lines.join('\n')}`);
}
