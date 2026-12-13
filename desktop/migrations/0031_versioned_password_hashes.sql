-- Existing rows are explicitly legacy profile 1; new credentials use profile 2.
ALTER TABLE local_users
ADD COLUMN password_hash_version INTEGER NOT NULL DEFAULT 1
CHECK (password_hash_version IN (1, 2));
