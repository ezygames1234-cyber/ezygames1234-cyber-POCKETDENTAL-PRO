CREATE INDEX practice_members_team_list_idx ON practice_members(practice_id,active,role,created_at);
CREATE TRIGGER practice_members_owner_role_immutable
BEFORE UPDATE OF role,active,practice_id,local_user_id ON practice_members
WHEN OLD.role='owner'
BEGIN SELECT RAISE(ABORT,'clinic owner membership cannot be changed or deactivated'); END;
CREATE TRIGGER practice_members_owner_no_delete
BEFORE DELETE ON practice_members
WHEN OLD.role='owner'
BEGIN SELECT RAISE(ABORT,'clinic owner membership cannot be deleted'); END;
