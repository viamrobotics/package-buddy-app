import { expect, test } from 'vitest';
import { boxStyle, clock, isStale, levelColor, levelMark, parseScene, request } from './scene';

const reply = {
  version: 1,
  at: 1000,
  status: { mode: 'ARMED', level: 'ok', message: 'Awaiting package', detail: 'Place a package, then step back' },
  interlock: { state: 'ZONE CLEAR', level: 'ok' },
  steps: [{ key: 'detect', label: 'CLEAR', state: 'todo' }],
  run: { recipient: null, location: null, pause_left: null },
  guard: { state: 'clear', reasons: [] },
  shelf: null,
  inventory: { '1': { recipient: 'Sam Example', placed_at: 900, status: 'shelved' } },
  last: null,
  delivered_today: 3,
  events: [{ at: 990, level: 'info', text: 'Zone empty' }],
};

test('a version 1 reply is shown as the robot sent it', () => {
  expect(parseScene(reply)).toBe(reply);
});

test('an unknown version is refused in plain words', () => {
  expect(() => parseScene({ ...reply, version: 2 })).toThrow('scene version 2; this app reads only version 1');
  expect(() => parseScene(null)).toThrow('version undefined');
});

test('an error from the robot is passed on, as an older module sends for an unknown command', () => {
  expect(() => parseScene({ error: "unknown command 'scene'" })).toThrow("The robot answered: unknown command 'scene'");
});

test('the poll carries no comment and STOP carries one', () => {
  expect(request('scene')).toEqual({ command: 'scene' });
  expect(request('stop')).toEqual({ command: 'stop', comment: 'Viam app: STOP' });
});

test('data is stale before the first good poll and 5 seconds after the last', () => {
  expect(isStale(null, 1000)).toBe(true);
  expect(isStale(1000, 6000)).toBe(false);
  expect(isStale(1000, 6001)).toBe(true);
});

test('every level has a colour, and an unknown one falls back', () => {
  const colours = ['ok', 'warn', 'err', 'info', 'idle', 'note'].map(levelColor);
  expect(new Set(colours).size).toBe(6);
  expect(levelColor('new-level')).toBe(levelColor('info'));
  expect(levelMark('err')).toBe('X');
  expect(levelMark('new-level')).toBe('');
});

test('a box scales with the picture it was measured in', () => {
  const box = { x_min: 192, y_min: 108, x_max: 960, y_max: 540, confidence: 0.5 };
  expect(boxStyle(box, 1920, 1080)).toEqual({ left: '10%', top: '10%', width: '40%', height: '40%' });
});

test('a time from another day carries its date', () => {
  const noon = new Date(2026, 0, 2, 12).getTime();
  expect(clock(noon / 1000 - 3600, noon)).toMatch(/^11:00:00$/);
  const earlier = clock(noon / 1000 - 20 * 86400, noon);
  expect(earlier).toContain('13');
  expect(earlier).toContain('12:00');
  expect(earlier).not.toContain('12:00:00');
});
