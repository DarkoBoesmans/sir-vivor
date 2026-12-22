import { expect, it } from 'vitest';
import { isOnline } from './status';
const s = { online: true, since: '2026-12-22T20:00:00+01:00', seen: '2026-12-22T21:00:00+01:00' };
it('online zolang er een recent teken van leven is', () => {
  expect(isOnline(s, Date.parse('2026-12-22T21:15:00+01:00'))).toBe(true);
  expect(isOnline(s, Date.parse('2026-12-22T21:30:00+01:00'))).toBe(false);
  expect(isOnline({ ...s, online: false }, Date.parse(s.seen))).toBe(false);
});
