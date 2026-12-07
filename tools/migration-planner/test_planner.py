import unittest
from planner import plan, stable_uuid

def snapshot():
    return {"practice_mapping_confirmed":True,"file_bytes_verified_ids":["f1"],"collections":{
      "patients":[{"id":"pat1","_source_id":"pat1","_present_fields":["fullName"],"fullName":"Fixture"}],
      "appointments":[],"toothStates":[],"treatmentPlans":[],"clinicalNotes":[],"payments":[],
      "labCases":[],"inventoryItems":[],"patientFiles":[],"auditLogs":[]}}

class PlannerTests(unittest.TestCase):
    def add(self,s,c,d):
        s["collections"][c].append(d)
        return plan(s)["records"][-1]
    def test_uuid_is_deterministic(self): self.assertEqual(stable_uuid("patients","x"),stable_uuid("patients","x"))
    def test_missing_raw_presence_is_review(self):
        r=self.add(snapshot(),"patients",{"id":"p2","fullName":"X"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED"); self.assertIn("MISSING_FIELD_PRESENCE",r["reasons"])
    def test_duplicate_id_rejected(self):
        s=snapshot(); s["collections"]["patients"].append({"id":"pat1","_source_id":"pat1","_present_fields":["fullName"],"fullName":"dup"})
        self.assertIn("DUPLICATE_SOURCE_ID",plan(s)["records"][1]["reasons"])
    def test_invalid_fdi_rejected(self):
        r=self.add(snapshot(),"toothStates",{"id":"t","_source_id":"t","_present_fields":["patientId","fdiCode","conditionCode"],"patientId":"pat1","fdiCode":"99","conditionCode":"CARIES","updatedByUserId":"u"})
        self.assertEqual(r["status"],"REJECTED"); self.assertIn("INVALID_FDI",r["reasons"])
    def test_broken_patient_link_rejected(self):
        r=self.add(snapshot(),"appointments",{"id":"a","_source_id":"a","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"other","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REJECTED")
    def test_partial_tender_sums(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","invoiceNumber":"I1","totalPaise":10000,"cashPaise":4000,"upiPaise":1000})
        self.assertEqual(r["status"],"READY")
    def test_overpayment_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","invoiceNumber":"I1","totalPaise":1000,"cashPaise":1200})
        self.assertIn("INVALID_TENDER_TOTAL",r["reasons"])
    def test_reversal_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","invoiceNumber":"I1","totalPaise":1000,"reversed":True})
        self.assertIn("REVERSED_PAYMENT_UNSUPPORTED",r["reasons"])
    def test_missing_note_author_review(self):
        r=self.add(snapshot(),"clinicalNotes",{"id":"n","_source_id":"n","_present_fields":["patientId"],"patientId":"pat1","subjective":"pain"})
        self.assertIn("MISSING_AUTHOR_IDENTITY",r["reasons"])
    def test_file_bytes_review(self):
        r=self.add(snapshot(),"patientFiles",{"id":"f2","_source_id":"f2","_present_fields":["patientId","localUri","fileType"],"patientId":"pat1","localUri":"content://x","fileType":"OPG_XRAY"})
        self.assertIn("MISSING_FILE_BYTES",r["reasons"])
    def test_consent_is_not_radiograph(self):
        r=self.add(snapshot(),"patientFiles",{"id":"f1","_source_id":"f1","_present_fields":["patientId","localUri","fileType"],"patientId":"pat1","localUri":"content://x","fileType":"CONSENT"})
        self.assertIn("CONSENT_NOT_RADIOGRAPH",r["reasons"])
    def test_practice_unconfirmed_review(self):
        s=snapshot(); s["practice_mapping_confirmed"]=False
        self.assertIn("PRACTICE_MAPPING_UNCONFIRMED",plan(s)["records"][0]["reasons"])
    def test_read_only_contract(self):
        result=plan(snapshot()); self.assertFalse(result["safety"]["supabase_writes"]); self.assertFalse(result["safety"]["firebase_writes"])
if __name__=="__main__": unittest.main()
