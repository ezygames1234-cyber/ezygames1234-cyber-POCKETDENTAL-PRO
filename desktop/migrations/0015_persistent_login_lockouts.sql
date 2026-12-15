CREATE TABLE local_login_attempts (
  username_key TEXT PRIMARY KEY CHECK (length(username_key) = 64),
  failure_count INTEGER NOT NULL CHECK (failure_count BETWEEN 1 AND 5),
  first_failure_at TEXT NOT NULL,
  locked_until TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX local_login_attempts_locked_until_idx
ON local_login_attempts(locked_until)
WHERE locked_until IS NOT NULL;
