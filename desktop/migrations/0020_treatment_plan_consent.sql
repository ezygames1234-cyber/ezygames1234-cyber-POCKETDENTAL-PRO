CREATE TABLE treatment_plan_consents (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  plan_id TEXT NOT NULL UNIQUE,
  signer_name TEXT NOT NULL CHECK(length(trim(signer_name)) BETWEEN 2 AND 160),
  signer_relationship TEXT NOT NULL CHECK(length(trim(signer_relationship)) BETWEEN 2 AND 80),
  consent_method TEXT NOT NULL CHECK(consent_method IN ('WRITTEN','VERBAL')),
  consent_statement TEXT NOT NULL CHECK(length(trim(consent_statement)) BETWEEN 20 AND 1000),
  plan_snapshot_json TEXT NOT NULL CHECK(length(plan_snapshot_json) BETWEEN 2 AND 1000000),
  plan_snapshot_sha256 TEXT NOT NULL CHECK(length(plan_snapshot_sha256)=64),
  consented_at TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(plan_id) REFERENCES treatment_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(recorded_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE TRIGGER treatment_plan_consents_same_plan_insert
BEFORE INSERT ON treatment_plan_consents
WHEN NOT EXISTS (
  SELECT 1 FROM treatment_plans p
  WHERE p.id=NEW.plan_id AND p.practice_id=NEW.practice_id AND p.patient_id=NEW.patient_id
    AND p.status IN ('DRAFT','ACTIVE')
)
BEGIN
  SELECT RAISE(ABORT,'consent must match a draft or active treatment plan in the same clinic');
END;

CREATE TRIGGER treatment_plan_consents_immutable_update
BEFORE UPDATE ON treatment_plan_consents
BEGIN
  SELECT RAISE(ABORT,'treatment plan consent records are immutable');
END;

CREATE TRIGGER treatment_plan_consents_immutable_delete
BEFORE DELETE ON treatment_plan_consents
BEGIN
  SELECT RAISE(ABORT,'treatment plan consent records cannot be deleted');
END;

CREATE TRIGGER treatment_plans_require_consent_update
BEFORE UPDATE OF status ON treatment_plans
WHEN NEW.status<>OLD.status AND NEW.status IN ('ACTIVE','COMPLETED')
  AND NOT EXISTS (
    SELECT 1 FROM treatment_plan_consents c
    WHERE c.plan_id=NEW.id AND c.practice_id=NEW.practice_id AND c.patient_id=NEW.patient_id
  )
BEGIN
  SELECT RAISE(ABORT,'record treatment plan consent before activation or completion');
END;
