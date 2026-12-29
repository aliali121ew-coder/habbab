-- Wrong passwords are counted per account AND address, so a stranger's tries lock only the stranger.
-- `key` is a keyed hash (src/lib/loginGuard.ts): no name, phone or address is stored. Rows a day old
-- are removed by the nightly job.
CREATE TABLE login_tries (
  key TEXT PRIMARY KEY,
  tries INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX idx_login_tries_at ON login_tries(at);

-- «سجل المندوبين»: a delegate's payment before a given day is one step in this index instead of a
-- walk over everything they ever collected.
CREATE INDEX idx_tx_receipt_day ON transactions(delegate_id, tx_date)
  WHERE type = 'delegate_receipt' AND deleted_at IS NULL;
