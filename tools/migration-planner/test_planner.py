import unittest
import json
from copy import deepcopy
from pathlib import Path
from planner import plan, stable_uuid

def snapshot():
    return {"practice_mapping_confirmed":True,"profile":{"clinicName":"Fixture Clinic","activeRole":"OWNER","_present_fields":["clinicName","activeRole"]},"branch_crosswalk":{},"role_crosswalk":{"OWNER":{"supabase_role":"owner","reviewed":True}},"identity_crosswalk":{},"file_bytes_verified_ids":["f1"],"collections":{
      "patients":[{"id":"pat1","_source_id":"pat1","_present_fields":["fullName"],"fullName":"Fixture","_practice_key":"clinic-a"}],
      "appointments":[],"toothStates":[],"treatmentPlans":[],"clinicalNotes":[],"payments":[],
      "labCases":[],"inventoryItems":[],"patientFiles":[],"auditLogs":[]}}

class PlannerTests(unittest.TestCase):
    def add(self,s,c,d):
        s["collections"][c].append(d)
        return plan(s)["records"][-1]
    def test_missing_profile_field_presence_requires_review(self):
        s=snapshot()
        s["profile"].pop("_present_fields")
        self.assertIn("PROFILE_FIELD_PRESENCE_UNVERIFIED",plan(s)["records"][0]["reasons"])
    def test_android_role_requires_explicit_sql_role_review(self):
        r=plan(snapshot())["records"][0]
        self.assertNotIn("ROLE_CROSSWALK_UNVERIFIED",r["reasons"])
    def test_unmapped_active_role_requires_review(self):
        s=snapshot()
        s["profile"]["activeRole"]="SUPER_ADMIN"
        self.assertIn("UNMAPPED_ROLE",plan(s)["records"][0]["reasons"])
    def test_planner_does_not_mutate_input_snapshot(self):
        s=snapshot()
        s["identity_crosswalk"]={"bad-uid":{"supabase_user_id":"not-a-uuid"}}
        before=deepcopy(s)
        plan(s)
        self.assertEqual(s,before)
    def test_profile_owner_identity_must_be_mapped(self):
        s=snapshot()
        s["profile"]["userId"]="firebase-owner-uid"
        s["profile"]["_present_fields"].append("userId")
        r=plan(s)["records"][0]
        self.assertIn("IDENTITY_MAPPING_UNCONFIRMED:profile.userId",r["reasons"])
    def test_profile_owner_requires_membership_verification(self):
        s=snapshot()
        s["profile"]["userId"]="firebase-owner-uid"
        s["identity_crosswalk"]["firebase-owner-uid"]={"supabase_user_id":"123e4567-e89b-12d3-a456-426614174003","membership_verified":True}
        r=plan(s)["records"][0]
        self.assertIn("IDENTITY_MEMBERSHIP_UNVERIFIED:profile.userId",r["reasons"])
    def test_role_mapping_must_be_explicitly_reviewed(self):
        s=snapshot()
        s["role_crosswalk"]["OWNER"]["reviewed"]=False
        self.assertIn("ROLE_CROSSWALK_UNVERIFIED",plan(s)["records"][0]["reasons"])
    def test_firebase_uid_needs_verified_supabase_identity(self):
        s=snapshot()
        s["collections"]["patients"][0]["userId"]="firebase-anonymous-uid"
        s["collections"]["patients"][0]["_present_fields"].append("userId")
        r=plan(s)["records"][0]
        self.assertIn("IDENTITY_MAPPING_UNCONFIRMED:userId",r["reasons"])
    def test_identity_mapping_requires_membership_verification_reference(self):
        s=snapshot()
        s["identity_crosswalk"]["firebase-uid"]={"supabase_user_id":"123e4567-e89b-12d3-a456-426614174002","membership_verified":True}
        s["collections"]["patients"][0]["userId"]="firebase-uid"
        s["collections"]["patients"][0]["_present_fields"].append("userId")
        r=plan(s)["records"][0]
        self.assertIn("IDENTITY_MEMBERSHIP_UNVERIFIED:userId",r["reasons"])
    def test_invalid_identity_uuid_rejects_record(self):
        s=snapshot()
        s["identity_crosswalk"]["firebase-uid"]={"supabase_user_id":"not-a-uuid","membership_verified":True,"verification_reference":"review-1"}
        s["collections"]["patients"][0]["userId"]="firebase-uid"
        s["collections"]["patients"][0]["_present_fields"].append("userId")
        r=plan(s)["records"][0]
        self.assertEqual(r["status"],"REJECTED")
        self.assertIn("IDENTITY_CROSSWALK_INVALID:userId",r["reasons"])
    def test_verified_identity_mapping_is_accepted(self):
        s=snapshot()
        s["identity_crosswalk"]["firebase-uid"]={"supabase_user_id":"123e4567-e89b-12d3-a456-426614174002","membership_verified":True,"verification_reference":"manual-membership-check-001"}
        s["collections"]["patients"][0]["userId"]="firebase-uid"
        s["collections"]["patients"][0]["_present_fields"].append("userId")
        r=plan(s)["records"][0]
        self.assertNotIn("IDENTITY_MAPPING_UNCONFIRMED:userId",r["reasons"])
        self.assertNotIn("IDENTITY_MEMBERSHIP_UNVERIFIED:userId",r["reasons"])
    def test_branch_without_approved_uuid_mapping_requires_review(self):
        r=self.add(snapshot(),"appointments",{"id":"ab","_source_id":"ab","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"pat1","_practice_key":"clinic-a","branchId":"indiranagar","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED")
        self.assertIn("BRANCH_MAPPING_UNVERIFIED",r["reasons"])
    def test_valid_branch_crosswalk_is_accepted(self):
        s=snapshot()
        s["branch_crosswalk"]={"indiranagar":"123e4567-e89b-12d3-a456-426614174001"}
        s["collections"]["appointments"].append({"id":"ab2","_source_id":"ab2","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"pat1","_practice_key":"clinic-a","branchId":"indiranagar","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        r=plan(s)["records"][-1]
        self.assertNotIn("BRANCH_MAPPING_UNVERIFIED",r["reasons"])
    def test_appointment_timestamp_must_be_valid(self):
        r=self.add(snapshot(),"appointments",{"id":"at","_source_id":"at","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"pat1","_practice_key":"clinic-a","startsAtEpochMs":0,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REJECTED")
        self.assertIn("INVALID_TIMESTAMP",r["reasons"])
    def test_appointment_doctor_name_is_not_a_dentist_identity(self):
        r=self.add(snapshot(),"appointments",{"id":"ad","_source_id":"ad","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status","doctorName"],"patientId":"pat1","_practice_key":"clinic-a","startsAtEpochMs":1760000000000,"durationMinutes":30,"status":"SCHEDULED","doctorName":"Dr Example"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED")
        self.assertIn("DENTIST_IDENTITY_UNVERIFIED",r["reasons"])
    def test_lab_case_without_order_number_requires_review(self):
        r=self.add(snapshot(),"labCases",{"id":"lb","_source_id":"lb","_present_fields":["patientId","vendorName","workType","status"],"patientId":"pat1","_practice_key":"clinic-a","vendorName":"Fixture Lab","workType":"Crown","status":"SENT"})
        self.assertIn("LAB_ORDER_NUMBER_UNAVAILABLE",r["reasons"])
    def test_negative_inventory_quantity_rejected(self):
        r=self.add(snapshot(),"inventoryItems",{"id":"iv","_source_id":"iv","_present_fields":["name","currentQty"],"_practice_key":"clinic-a","name":"Fixture item","currentQty":-1})
        self.assertEqual(r["status"],"REJECTED")
        self.assertIn("INVALID_INVENTORY_QUANTITY",r["reasons"])
    def test_incomplete_export_is_rejected(self):
        s=snapshot()
        del s["collections"]["auditLogs"]
        with self.assertRaisesRegex(ValueError,"missing collections"):
            plan(s)
    def test_non_array_collection_is_rejected(self):
        s=snapshot()
        s["collections"]["appointments"]=None
        with self.assertRaisesRegex(ValueError,"must be arrays"):
            plan(s)
    def test_invalid_file_verification_list_is_rejected(self):
        s=snapshot()
        s["file_bytes_verified_ids"]="f1"
        with self.assertRaisesRegex(ValueError,"must be an array"):
            plan(s)
    def test_committed_template_is_valid_and_empty(self):
        template=Path(__file__).with_name("snapshot.template.json")
        result=plan(json.loads(template.read_text(encoding="utf-8")))
        self.assertEqual(sum(result["collection_counts"].values()),0)
        self.assertEqual(result["status_counts"],{"READY":0,"REVIEW_REQUIRED":0,"REJECTED":0})
    def test_uuid_is_deterministic(self): self.assertEqual(stable_uuid("patients","x"),stable_uuid("patients","x"))
    def test_existing_crosswalk_uuid_is_reused(self):
        approved="123e4567-e89b-12d3-a456-426614174000"
        result=plan(snapshot(),{"crosswalk":{"patients/pat1":approved}})
        self.assertEqual(result["records"][0]["proposed_uuid"],approved)
        self.assertEqual(result["crosswalk"]["patients/pat1"],approved)
    def test_invalid_crosswalk_uuid_is_rejected(self):
        result=plan(snapshot(),{"crosswalk":{"patients/pat1":"not-a-uuid"}})
        self.assertEqual(result["records"][0]["status"],"REJECTED")
        self.assertIn("CROSSWALK_UUID_CONFLICT",result["records"][0]["reasons"])
        self.assertNotIn("patients/pat1",result["crosswalk"])
    def test_duplicate_crosswalk_uuid_assignments_are_rejected(self):
        s=snapshot()
        s["collections"]["patients"].append({"id":"pat2","_source_id":"pat2","_present_fields":["fullName"],"fullName":"Second","_practice_key":"clinic-a"})
        duplicate="123e4567-e89b-12d3-a456-426614174000"
        result=plan(s,{"crosswalk":{"patients/pat1":duplicate,"patients/pat2":duplicate}})
        self.assertTrue(all(r["status"]=="REJECTED" for r in result["records"]))
        self.assertNotIn("patients/pat1",result["crosswalk"])
        self.assertNotIn("patients/pat2",result["crosswalk"])
    def test_missing_raw_presence_is_review(self):
        r=self.add(snapshot(),"patients",{"id":"p2","fullName":"X"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED"); self.assertIn("MISSING_FIELD_PRESENCE",r["reasons"])
    def test_duplicate_id_rejected(self):
        s=snapshot(); s["collections"]["patients"].append({"id":"pat1","_source_id":"pat1","_present_fields":["fullName"],"fullName":"dup"})
        self.assertIn("DUPLICATE_SOURCE_ID",plan(s)["records"][1]["reasons"])
    def test_invalid_fdi_rejected(self):
        r=self.add(snapshot(),"toothStates",{"id":"t","_source_id":"t","_present_fields":["patientId","fdiCode","conditionCode","dentitionType"],"patientId":"pat1","_practice_key":"clinic-a","fdiCode":"99","conditionCode":"CARIES","dentitionType":"ADULT","updatedByUserId":"u"})
        self.assertEqual(r["status"],"REJECTED"); self.assertIn("INVALID_FDI",r["reasons"])
    def test_invalid_tooth_condition_rejected(self):
        r=self.add(snapshot(),"toothStates",{"id":"t2","_source_id":"t2","_present_fields":["patientId","fdiCode","conditionCode","dentitionType"],"patientId":"pat1","_practice_key":"clinic-a","fdiCode":"46","conditionCode":"NOT_A_CONDITION","dentitionType":"ADULT","updatedByUserId":"u"})
        self.assertEqual(r["status"],"REJECTED"); self.assertIn("INVALID_CONDITION",r["reasons"])
    def test_full_mouth_plan_requires_review(self):
        r=self.add(snapshot(),"treatmentPlans",{"id":"pl1","_source_id":"pl1","_present_fields":["patientId","title","procedureName","unitFeePaise"],"patientId":"pat1","_practice_key":"clinic-a","title":"Full mouth","procedureName":"Rehab","unitFeePaise":1000,"fdiCode":"Full","createdByUserId":"u"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED"); self.assertIn("FULL_MOUTH_PLAN_REVIEW",r["reasons"])
    def test_broken_patient_link_rejected(self):
        r=self.add(snapshot(),"appointments",{"id":"a","_source_id":"a","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"other","_practice_key":"clinic-a","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REJECTED")
    def test_cross_practice_patient_reference_rejected(self):
        r=self.add(snapshot(),"appointments",{"id":"a2","_source_id":"a2","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"pat1","_practice_key":"clinic-b","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REJECTED"); self.assertIn("CROSS_PRACTICE_REFERENCE:patientId",r["reasons"])
    def test_missing_practice_scope_requires_review(self):
        r=self.add(snapshot(),"appointments",{"id":"a3","_source_id":"a3","_present_fields":["patientId","startsAtEpochMs","durationMinutes","status"],"patientId":"pat1","startsAtEpochMs":1,"durationMinutes":30,"status":"SCHEDULED"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED"); self.assertIn("PRACTICE_SCOPE_UNVERIFIED",r["reasons"])
    def test_partial_tender_sums(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I1","subtotalPaise":10000,"discountPaise":0,"gstBps":0,"gstPaise":0,"totalPaise":10000,"cashPaise":4000,"upiPaise":1000,"status":"PARTIAL"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED")
        self.assertIn("AGGREGATED_TENDER_HISTORY",r["reasons"])
    def test_overpayment_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","invoiceNumber":"I1","totalPaise":1000,"cashPaise":1200})
        self.assertIn("INVALID_TENDER_TOTAL",r["reasons"])
    def test_malformed_discount_does_not_crash(self):
        r=self.add(snapshot(),"payments",{"id":"pd","_source_id":"pd","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"ID","subtotalPaise":1000,"discountPaise":"bad","gstBps":0,"gstPaise":0,"totalPaise":1000,"status":"DUE"})
        self.assertEqual(r["status"],"REJECTED"); self.assertIn("INVALID_AMOUNT",r["reasons"])
    def test_invoice_discount_and_gst_reconciled(self):
        r=self.add(snapshot(),"payments",{"id":"pd2","_source_id":"pd2","_present_fields":["patientId","invoiceNumber","subtotalPaise","discountPaise","gstBps","gstPaise","totalPaise","status"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I2","subtotalPaise":10000,"discountPaise":1000,"gstBps":1800,"gstPaise":1620,"totalPaise":10620,"status":"DUE"})
        self.assertIn("DISCOUNT_SCHEMA_GAP",r["reasons"])
    def test_android_sql_rounding_difference_review(self):
        r=self.add(snapshot(),"payments",{"id":"pr","_source_id":"pr","_present_fields":["patientId","invoiceNumber","subtotalPaise","discountPaise","gstBps","gstPaise","totalPaise","status"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I3","subtotalPaise":1010,"discountPaise":0,"gstBps":500,"gstPaise":50,"totalPaise":1060,"status":"DUE"})
        self.assertEqual(r["status"],"REVIEW_REQUIRED")
        self.assertIn("SQL_ROUNDING_DIFFERENCE",r["reasons"])
    def test_inconsistent_payment_status_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"ps","_source_id":"ps","_present_fields":["patientId","invoiceNumber","subtotalPaise","discountPaise","gstBps","gstPaise","totalPaise","status"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I4","subtotalPaise":1000,"discountPaise":0,"gstBps":0,"gstPaise":0,"totalPaise":1000,"status":"PAID"})
        self.assertEqual(r["status"],"REJECTED")
        self.assertIn("INVALID_PAYMENT_STATUS",r["reasons"])
    def test_invalid_invoice_arithmetic_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"pi","_source_id":"pi","_present_fields":["patientId","invoiceNumber","subtotalPaise","discountPaise","gstBps","gstPaise","totalPaise","status"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I5","subtotalPaise":1000,"discountPaise":0,"gstBps":1800,"gstPaise":0,"totalPaise":1000,"status":"DUE"})
        self.assertEqual(r["status"],"REJECTED")
        self.assertIn("INVALID_INVOICE_TOTAL",r["reasons"])
    def test_gst_rate_above_sql_limit_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"pg","_source_id":"pg","_present_fields":["patientId","invoiceNumber","subtotalPaise","discountPaise","gstBps","gstPaise","totalPaise","status"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I6","subtotalPaise":1000,"discountPaise":0,"gstBps":3000,"gstPaise":300,"totalPaise":1300,"status":"DUE"})
        self.assertIn("INVALID_GST_RATE",r["reasons"])
    def test_reversal_rejected(self):
        r=self.add(snapshot(),"payments",{"id":"p","_source_id":"p","_present_fields":["patientId","invoiceNumber","totalPaise"],"patientId":"pat1","_practice_key":"clinic-a","invoiceNumber":"I1","subtotalPaise":1000,"discountPaise":0,"gstBps":0,"gstPaise":0,"totalPaise":1000,"status":"REVERSED","reversed":True})
        self.assertIn("REVERSED_PAYMENT_UNSUPPORTED",r["reasons"])
    def test_missing_note_author_review(self):
        r=self.add(snapshot(),"clinicalNotes",{"id":"n","_source_id":"n","_present_fields":["patientId"],"patientId":"pat1","_practice_key":"clinic-a","subjective":"pain"})
        self.assertIn("MISSING_AUTHOR_IDENTITY",r["reasons"])
    def test_file_bytes_review(self):
        r=self.add(snapshot(),"patientFiles",{"id":"f2","_source_id":"f2","_present_fields":["patientId","localUri","fileType"],"patientId":"pat1","_practice_key":"clinic-a","localUri":"content://x","fileType":"OPG_XRAY"})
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
