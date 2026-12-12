ALTER TABLE practices ADD COLUMN address TEXT CHECK (address IS NULL OR length(address) <= 500);
ALTER TABLE practices ADD COLUMN phone TEXT CHECK (phone IS NULL OR length(phone) <= 30);
ALTER TABLE practices ADD COLUMN email TEXT CHECK (email IS NULL OR length(email) <= 254);
ALTER TABLE practices ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (length(timezone) BETWEEN 1 AND 64);
ALTER TABLE practices ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR'));
CREATE INDEX branches_practice_active_name_idx ON branches(practice_id,is_active,name);
CREATE TRIGGER branches_no_delete
BEFORE DELETE ON branches
BEGIN SELECT RAISE(ABORT,'clinic branches are retained; deactivate instead'); END;
