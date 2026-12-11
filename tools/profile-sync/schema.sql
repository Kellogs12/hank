-- dx.bi viewer sync: one row per Stremio account and synced key.
-- t: when the device changed it (the most recent wins); s: when this server stored it (what a device
-- asks for with "since"); v: the value, as JSON. The Stremio session key is never stored.
CREATE TABLE IF NOT EXISTS entries (
  account TEXT NOT NULL,
  k TEXT NOT NULL,
  t INTEGER NOT NULL,
  v TEXT NOT NULL,
  s INTEGER NOT NULL,
  PRIMARY KEY (account, k)
);
CREATE INDEX IF NOT EXISTS entries_since ON entries (account, s);

-- What each account holds, kept up to date by the triggers below: a write checks the account's
-- limits against this one row, instead of adding up all its rows again for every key it writes.
-- size: every row's key and value in bytes, plus 64 for the row itself (worker.js, ROW).
CREATE TABLE IF NOT EXISTS accounts (
  account TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  size INTEGER NOT NULL DEFAULT 0
);
-- (accounts stored before this table existed: counted once, when this schema is applied)
INSERT OR IGNORE INTO accounts (account, n, size)
  SELECT account, COUNT(*), SUM(LENGTH(CAST(k AS BLOB)) + LENGTH(CAST(v AS BLOB)) + 64) FROM entries GROUP BY account;
CREATE TRIGGER IF NOT EXISTS entries_added AFTER INSERT ON entries BEGIN
  INSERT INTO accounts (account, n, size) VALUES (NEW.account, 1, LENGTH(CAST(NEW.k AS BLOB)) + LENGTH(CAST(NEW.v AS BLOB)) + 64)
    ON CONFLICT (account) DO UPDATE SET n = n + 1, size = size + excluded.size;
END;
CREATE TRIGGER IF NOT EXISTS entries_changed AFTER UPDATE OF v ON entries BEGIN
  UPDATE accounts SET size = size - LENGTH(CAST(OLD.v AS BLOB)) + LENGTH(CAST(NEW.v AS BLOB)) WHERE account = NEW.account;
END;
CREATE TRIGGER IF NOT EXISTS entries_removed AFTER DELETE ON entries BEGIN
  UPDATE accounts SET n = n - 1, size = size - LENGTH(CAST(OLD.k AS BLOB)) - LENGTH(CAST(OLD.v AS BLOB)) - 64 WHERE account = OLD.account;
END;
