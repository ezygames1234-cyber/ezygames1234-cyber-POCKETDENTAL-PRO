CREATE TABLE practices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE local_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_norm TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 120),
  password_salt_hex TEXT NOT NULL CHECK (length(password_salt_hex) = 32),
  password_hash_hex TEXT NOT NULL CHECK (length(password_hash_hex) = 128),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE practice_members (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  local_user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'dentist', 'receptionist', 'assistant', 'accountant')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (practice_id, local_user_id),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (local_user_id) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE TABLE patients (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_code TEXT NOT NULL,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 120),
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (practice_id, patient_code),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX patients_practice_name_idx ON patients(practice_id, active, full_name);
CREATE INDEX patients_practice_phone_idx ON patients(practice_id, phone_normalized);
CREATE INDEX practice_members_user_idx ON practice_members(local_user_id, active);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (actor_user_id) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX audit_logs_practice_time_idx ON audit_logs(practice_id, created_at);

CREATE TRIGGER audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit logs are immutable');
END;

CREATE TRIGGER audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit logs are immutable');
END;
