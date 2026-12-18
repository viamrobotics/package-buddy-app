// The reply to package-buddy's `scene` DoCommand, and what this page derives from it.
// The robot sends the words and levels; nothing here works them out.

export const VERSION = 1;
export const STALE_MS = 5000;

// The one place a level becomes a colour or a mark.
const LEVEL_COLORS: Record<string, string> = {
  ok: '#50ff78',
  warn: '#ffcc00',
  err: '#ff3224',
  info: '#ffaa00',
  idle: '#8f8f84',
  note: '#e8e4d8',
};
export const levelColor = (level: string) => LEVEL_COLORS[level] ?? LEVEL_COLORS.info;
const LEVEL_MARKS: Record<string, string> = { ok: '+', warn: '!', err: 'X' };
export const levelMark = (level: string) => LEVEL_MARKS[level] ?? '';

export interface Box {
  x_min: number;
  y_min: number;
  x_max: number;
  y_max: number;
  confidence: number;
}

export interface Scene {
  version: number;
  at: number;
  status: { mode: string; level: string; message: string; detail: string };
  interlock: { state: string; level: string };
  steps: { key: string; label: string; state: string }[];
  run: { recipient: string | null; location: string | null; pause_left: number | null };
  guard: { state: string; reasons: string[] };
  shelf: { camera: string | null; seen: number | null; records: number | null; packages: Box[]; unsure: Box[] } | null;
  inventory: Record<string, { recipient: string | null; placed_at: number; status: string }> | null;
  last: { ok: boolean; at: number; recipient: string | null; location: string | null; error: string | null } | null;
  delivered_today: number;
  events: { at: number; level: string; text: string }[];
}

export function parseScene(reply: unknown): Scene {
  const r = (reply ?? {}) as { error?: unknown; version?: unknown };
  if (typeof r.error === 'string') throw new Error(`The robot answered: ${r.error}`);
  if (r.version !== VERSION) {
    throw new Error(`The robot sent scene version ${String(r.version)}; this app reads only version ${VERSION}. Update the app.`);
  }
  return reply as Scene;
}

// The only commands this page sends. Neither moves the arm.
export type Command = 'scene' | 'stop';

// A comment writes a line to the robot's event log, so the once-a-second poll carries none.
export const request = (command: Command): Record<string, string> =>
  command === 'stop' ? { command, comment: 'Viam app: STOP' } : { command };

export const isStale = (goodAt: number | null, now: number) => goodAt === null || now - goodAt > STALE_MS;

// A box in picture pixels, as CSS percentages of that picture.
export function boxStyle(box: Box, width: number, height: number) {
  const pct = (value: number, of: number) => `${(100 * value) / of}%`;
  return {
    left: pct(box.x_min, width),
    top: pct(box.y_min, height),
    width: pct(box.x_max - box.x_min, width),
    height: pct(box.y_max - box.y_min, height),
  };
}

// Seconds since the epoch, as a 24-hour time of day; with the date when it is not today.
export function clock(at: number, now = Date.now()): string {
  const when = new Date(at * 1000);
  if (when.toDateString() === new Date(now).toDateString()) return when.toLocaleTimeString([], { hourCycle: 'h23' });
  return when.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
