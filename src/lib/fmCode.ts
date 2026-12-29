import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { batch, first, stmt } from './db';

/** FM-0001: the serial of a subscriber ('s') or an account the manager makes ('d'), four digits, wider once they run out. */
export const fmCode = (n: number | null | undefined) => (n ? `FM-${String(n).padStart(4, '0')}` : null);

/** The next number, held for this manager until the record is saved: one open reservation per user
 *  (kept under src_id = -user id), so asking again gives the same one. */
export async function holdFm(c: Context<AppEnv>, src: 's' | 'd'): Promise<number> {
  const held = -c.get('user').id;
  const read = () => first<{ n: number }>(c, 'SELECT n FROM fm_serials WHERE src = ? AND src_id = ?', src, held);
  const row = await read();
  if (row) return row.n;
  await stmt(c, 'INSERT OR IGNORE INTO fm_serials (src, src_id) VALUES (?, ?)', src, held).run();
  return (await read())!.n;
}

/** The number shown in the window (held under src_id = -user) takes the place of the one the
 *  trigger just gave the new record, and that one goes back. */
export async function claimFm(c: Context<AppEnv>, src: 's' | 'd', id: number, serial: number) {
  const held = -c.get('user').id;
  await batch(c, [
    stmt(c, 'DELETE FROM fm_serials WHERE src = ? AND src_id = ? AND EXISTS (SELECT 1 FROM fm_serials WHERE n = ? AND src = ? AND src_id = ?)', src, id, serial, src, held),
    stmt(c, 'UPDATE fm_serials SET src_id = ? WHERE n = ? AND src = ? AND src_id = ?', id, serial, src, held),
    stmt(c, "UPDATE sqlite_sequence SET seq = (SELECT MAX(n) FROM fm_serials) WHERE name = 'fm_serials'"),
  ]);
}
