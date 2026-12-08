#!/usr/bin/env python3
"""Offline, read-only Firestore to Supabase assessment. No network or database clients."""
from __future__ import annotations
import argparse, hashlib, json, sys, uuid
from pathlib import Path
from typing import Any

NAMESPACE = uuid.UUID("2d3a67b0-11d8-5c9a-9df1-4df3e62d7e81")
COLLECTIONS = ("patients","appointments","toothStates","treatmentPlans","clinicalNotes","payments","labCases","inventoryItems","patientFiles","auditLogs")
REF_FIELDS = {"appointments":("patientId",),"toothStates":("patientId",),"treatmentPlans":("patientId",),"clinicalNotes":("patientId",),"payments":("patientId",),"labCases":("patientId",),"patientFiles":("patientId",)}
VALID_TOOTH_CONDITIONS = {"HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"}
VALID_FDI = {str(n) for n in list(range(11,19))+list(range(21,29))+list(range(31,39))+list(range(41,49))+list(range(51,56))+list(range(61,66))+list(range(71,76))+list(range(81,86))}
REQUIRED = {
 "patients":("fullName",),
 "appointments":("patientId","startsAtEpochMs","durationMinutes","status"),
 "toothStates":("patientId","fdiCode","conditionCode","dentitionType"),
 "treatmentPlans":("patientId","title","procedureName","unitFeePaise"),
 "clinicalNotes":("patientId",),
 "payments":("patientId","invoiceNumber","totalPaise"),
 "labCases":("patientId","vendorName","workType","status"),
 "inventoryItems":("name","currentQty"),
 "patientFiles":("patientId","localUri","fileType"),
 "auditLogs":("action","entityType"),
}
HARD = {"MISSING_SOURCE_ID","DUPLICATE_SOURCE_ID","MISSING_REQUIRED_FIELD","BROKEN_PATIENT_REFERENCE","CROSS_PRACTICE_REFERENCE","INVALID_FDI","INVALID_AMOUNT","INVALID_DURATION","INVALID_STATUS","INVALID_TENDER_TOTAL","INVALID_INVOICE_TOTAL","INVALID_GST_RATE","INVALID_PAYMENT_STATUS","REVERSED_PAYMENT_UNSUPPORTED","INVALID_CONDITION","IDENTITY_CROSSWALK_INVALID","INVALID_TIMESTAMP","INVALID_INVENTORY_QUANTITY"}
REVIEW = {"MISSING_AUTHOR_IDENTITY","MISSING_ACTOR_IDENTITY","UNMAPPED_ROLE","ROLE_MAPPING_UNCONFIRMED","IDENTITY_MAPPING_UNCONFIRMED","IDENTITY_MEMBERSHIP_UNVERIFIED","IDENTITY_CROSSWALK_INVALID","ROLE_CROSSWALK_UNVERIFIED","MISSING_FILE_BYTES","CONSENT_NOT_RADIOGRAPH","MISSING_FIELD_PRESENCE","PRACTICE_MAPPING_UNCONFIRMED","PRACTICE_SCOPE_UNVERIFIED","BRANCH_MAPPING_UNVERIFIED","PROFILE_FIELD_PRESENCE_UNVERIFIED","DISCOUNT_SCHEMA_GAP","RECEIPT_REVERSAL_SCHEMA_GAP","AGGREGATED_TENDER_HISTORY","SQL_ROUNDING_DIFFERENCE","INVENTORY_HISTORY_UNAVAILABLE","NO_SQL_TARGET_FIELDS","FULL_MOUTH_PLAN_REVIEW","DENTIST_IDENTITY_UNVERIFIED","LAB_ORDER_NUMBER_UNAVAILABLE"}

def canonical(value: Any) -> bytes:
    return json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()
def stable_uuid(collection: str, source_id: str) -> str:
    return str(uuid.uuid5(NAMESPACE,f"{collection}/{source_id}"))
def has_field(doc: dict, field: str) -> bool:
    fields=doc.get("_present_fields")
    return field in fields if isinstance(fields,list) else field in doc

def assess(collection: str, doc: dict, patient_index: dict, verified_files: set, practice_ok: bool, branch_crosswalk: dict, profile_issues: list, identity_crosswalk: dict, identity_issues: list) -> dict:
    reasons=[]
    sid=doc.get("_source_id") or doc.get("id")
    if not isinstance(sid,str) or not sid.strip():
        reasons.append("MISSING_SOURCE_ID"); sid=None
    for field in REQUIRED.get(collection,()):
        if not has_field(doc,field) or doc.get(field) is None or doc.get(field)=="":
            reasons.append("MISSING_REQUIRED_FIELD:"+field)
    if not practice_ok: reasons.append("PRACTICE_MAPPING_UNCONFIRMED")
    reasons.extend(profile_issues)
    reasons.extend(identity_issues)
    for identity_field in ("userId","authorUserId","createdByUserId","updatedByUserId","actorUserId"):
        source_uid=doc.get(identity_field)
        if source_uid:
            entry=identity_crosswalk.get(str(source_uid))
            if str(source_uid) in identity_issues:
                reasons.append("IDENTITY_CROSSWALK_INVALID:"+identity_field)
            elif not isinstance(entry,dict):
                reasons.append("IDENTITY_MAPPING_UNCONFIRMED:"+identity_field)
            else:
                try: uuid.UUID(str(entry.get("supabase_user_id")))
                except (ValueError,TypeError,AttributeError): reasons.append("IDENTITY_CROSSWALK_INVALID:"+identity_field)
                if entry.get("membership_verified") is not True or not isinstance(entry.get("verification_reference"),str) or not entry.get("verification_reference").strip():
                    reasons.append("IDENTITY_MEMBERSHIP_UNVERIFIED:"+identity_field)
    branch_id=doc.get("branchId")
    if branch_id:
        target_branch=branch_crosswalk.get(str(branch_id))
        try: uuid.UUID(str(target_branch))
        except (ValueError,TypeError,AttributeError): reasons.append("BRANCH_MAPPING_UNVERIFIED")
    if not isinstance(doc.get("_practice_key"),str) or not doc.get("_practice_key").strip(): reasons.append("PRACTICE_SCOPE_UNVERIFIED")
    for field in REF_FIELDS.get(collection,()):
        patient_id=doc.get(field)
        if not isinstance(patient_id,str) or patient_id not in patient_index:
            reasons.append("BROKEN_PATIENT_REFERENCE:"+field)
        else:
            patient_scope=patient_index[patient_id]
            record_scope=doc.get("_practice_key")
            if record_scope is None or patient_scope is None:
                reasons.append("PRACTICE_SCOPE_UNVERIFIED")
            elif record_scope != patient_scope:
                reasons.append("CROSS_PRACTICE_REFERENCE:"+field)
    if collection=="toothStates":
        fdi=str(doc.get("fdiCode",""))
        if fdi not in VALID_FDI: reasons.append("INVALID_FDI")
        dentition=doc.get("dentitionType")
        if dentition=="ADULT" and fdi and fdi[0] in "5678": reasons.append("INVALID_FDI")
        if dentition=="PRIMARY" and fdi and fdi[0] in "1234": reasons.append("INVALID_FDI")
        if doc.get("conditionCode") not in VALID_TOOTH_CONDITIONS: reasons.append("INVALID_CONDITION")
    if collection=="treatmentPlans":
        fdi=doc.get("fdiCode")
        if fdi=="Full": reasons.append("FULL_MOUTH_PLAN_REVIEW")
        elif fdi not in (None,"") and str(fdi) not in VALID_FDI: reasons.append("INVALID_FDI")
    if collection=="appointments":
        try:
            starts=int(doc.get("startsAtEpochMs",0))
            duration=int(doc.get("durationMinutes",0))
            if starts<=0 or starts>253402300799999: reasons.append("INVALID_TIMESTAMP")
            if duration<=0 or duration>1440 or starts+duration*60000>253402300799999: reasons.append("INVALID_DURATION")
        except (TypeError,ValueError,OverflowError): reasons.append("INVALID_TIMESTAMP")
        if doc.get("status") not in {"SCHEDULED","ARRIVED","IN_TREATMENT","COMPLETED","NO_SHOW","CANCELLED"}: reasons.append("INVALID_STATUS")
        if doc.get("doctorName") and not doc.get("dentistUserId"): reasons.append("DENTIST_IDENTITY_UNVERIFIED")
    if collection=="payments":
        discount=0
        try:
            subtotal=int(doc.get("subtotalPaise",0) or 0)
            discount=int(doc.get("discountPaise",0) or 0)
            gst_bps=int(doc.get("gstBps",0) or 0)
            gst=int(doc.get("gstPaise",0) or 0)
            total=int(doc.get("totalPaise",-1))
            tenders={k:int(doc.get(k,0) or 0) for k in ("cashPaise","upiPaise","cardPaise")}
            paid=sum(tenders.values())
            if subtotal<=0 or discount<0 or discount>subtotal or total<0 or any(v<0 for v in tenders.values()):
                reasons.append("INVALID_AMOUNT")
            if gst_bps<0 or gst_bps>2800:
                reasons.append("INVALID_GST_RATE")
            else:
                taxable=subtotal-discount
                expected_gst=(taxable*gst_bps)//10000
                expected_total=taxable+expected_gst
                sql_gst=(taxable*gst_bps+5000)//10000
                sql_total=taxable+sql_gst
                if gst!=expected_gst or total!=expected_total:
                    reasons.append("INVALID_INVOICE_TOTAL")
                elif gst!=sql_gst or total!=sql_total:
                    reasons.append("SQL_ROUNDING_DIFFERENCE")
            if paid>total: reasons.append("INVALID_TENDER_TOTAL")
            expected_status="DUE" if paid==0 else ("PARTIAL" if paid<total else "PAID")
            if doc.get("status")!=expected_status: reasons.append("INVALID_PAYMENT_STATUS")
            if paid>0:
                reasons.append("AGGREGATED_TENDER_HISTORY")
        except (TypeError,ValueError,OverflowError):
            reasons.append("INVALID_AMOUNT")
        if doc.get("reversed") or doc.get("status")=="REVERSED":
            reasons.extend(("REVERSED_PAYMENT_UNSUPPORTED","RECEIPT_REVERSAL_SCHEMA_GAP"))
        if discount>0:
            reasons.append("DISCOUNT_SCHEMA_GAP")
    if collection=="clinicalNotes" and not doc.get("authorUserId"): reasons.append("MISSING_AUTHOR_IDENTITY")
    if collection in ("toothStates","auditLogs") and not doc.get("updatedByUserId") and not doc.get("actorUserId"): reasons.append("MISSING_ACTOR_IDENTITY")
    if collection in ("treatmentPlans","labCases") and not doc.get("createdByUserId"): reasons.append("MISSING_ACTOR_IDENTITY")
    if collection=="patientFiles":
        if doc.get("fileType")=="CONSENT": reasons.append("CONSENT_NOT_RADIOGRAPH")
        if sid and sid not in verified_files: reasons.append("MISSING_FILE_BYTES")
    if collection=="inventoryItems":
        try:
            quantity=float(doc.get("currentQty",-1))
            threshold=float(doc.get("minThresholdQty",0) or 0)
            if quantity<0 or threshold<0 or len(str(doc.get("currentQty","")).split(".")[-1])>3: reasons.append("INVALID_INVENTORY_QUANTITY")
        except (TypeError,ValueError,OverflowError): reasons.append("INVALID_INVENTORY_QUANTITY")
        reasons.append("INVENTORY_HISTORY_UNAVAILABLE")
        if not doc.get("createdByUserId"): reasons.append("MISSING_ACTOR_IDENTITY")
    if collection=="labCases":
        if not doc.get("orderNumber"): reasons.append("LAB_ORDER_NUMBER_UNAVAILABLE")
        if not doc.get("createdByUserId"): reasons.append("MISSING_ACTOR_IDENTITY")
    if any(k in doc for k in ("address","emergencyContact","chairName","parentNoteId","gstin","upiId","whatsappOptOut","reversalReason")):
        reasons.append("NO_SQL_TARGET_FIELDS")
    if not isinstance(doc.get("_present_fields"),list): reasons.append("MISSING_FIELD_PRESENCE")
    hard=any(x.split(":")[0] in HARD for x in reasons)
    review=any(x.split(":")[0] in REVIEW for x in reasons)
    return {"collection":collection,"source_id":sid,"proposed_uuid":stable_uuid(collection,sid) if sid else None,
            "status":"REJECTED" if hard else ("REVIEW_REQUIRED" if review else "READY"),"reasons":sorted(set(reasons))}

def plan(snapshot: dict, old_crosswalk: dict|None=None) -> dict:
    if not isinstance(snapshot,dict): raise ValueError("Snapshot root must be an object.")
    collections=snapshot.get("collections")
    if not isinstance(collections,dict): raise ValueError("Input must contain a collections object.")
    missing=[name for name in COLLECTIONS if name not in collections]
    if missing: raise ValueError("Snapshot is incomplete; missing collections: "+", ".join(missing))
    invalid=[name for name in COLLECTIONS if not isinstance(collections[name],list)]
    if invalid: raise ValueError("Collections must be arrays: "+", ".join(invalid))
    profile=snapshot.get("profile")
    if not isinstance(profile,dict): raise ValueError("Snapshot must include the raw practice profile object.")
    branch_crosswalk=snapshot.get("branch_crosswalk",{})
    if not isinstance(branch_crosswalk,dict): raise ValueError("branch_crosswalk must be an object.")
    identity_crosswalk=snapshot.get("identity_crosswalk",{})
    if not isinstance(identity_crosswalk,dict): raise ValueError("identity_crosswalk must be an object.")
    identity_crosswalk=dict(identity_crosswalk)
    profile_issues=[]
    if not isinstance(profile.get("_present_fields"),list): profile_issues.append("PROFILE_FIELD_PRESENCE_UNVERIFIED")
    elif "clinicName" not in profile["_present_fields"]: profile_issues.append("PROFILE_FIELD_PRESENCE_UNVERIFIED")
    role_crosswalk=snapshot.get("role_crosswalk",{})
    if not isinstance(role_crosswalk,dict): raise ValueError("role_crosswalk must be an object.")
    if "activeRole" in profile:
        source_role=profile.get("activeRole")
        role_entry=role_crosswalk.get(str(source_role))
        target_role=role_entry.get("supabase_role") if isinstance(role_entry,dict) else None
        if source_role not in {"OWNER","RECEPTION","DENTIST","ASSISTANT","ACCOUNTANT"}: profile_issues.append("UNMAPPED_ROLE")
        elif target_role not in {"owner","admin","dentist","receptionist","assistant","accountant"} or role_entry.get("reviewed") is not True: profile_issues.append("ROLE_CROSSWALK_UNVERIFIED")
    identity_keys=[]; invalid_identity_keys=set(); identity_targets={}
    for source_uid,entry in identity_crosswalk.items():
        if not isinstance(entry,dict):
            invalid_identity_keys.add(source_uid); continue
        try: target_uid=str(uuid.UUID(str(entry.get("supabase_user_id"))))
        except (ValueError,TypeError,AttributeError):
            invalid_identity_keys.add(source_uid); continue
        identity_targets.setdefault(target_uid,[]).append(source_uid)
    for source_uids in identity_targets.values():
        if len(source_uids)>1: invalid_identity_keys.update(source_uids)
    for source_uid in invalid_identity_keys: identity_crosswalk.pop(source_uid,None)
    profile_uid=profile.get("userId")
    if profile_uid:
        if str(profile_uid) in invalid_identity_keys: profile_issues.append("IDENTITY_CROSSWALK_INVALID:profile.userId")
        elif str(profile_uid) not in identity_crosswalk: profile_issues.append("IDENTITY_MAPPING_UNCONFIRMED:profile.userId")
        else:
            owner_entry=identity_crosswalk[str(profile_uid)]
            if owner_entry.get("membership_verified") is not True or not isinstance(owner_entry.get("verification_reference"),str) or not owner_entry.get("verification_reference").strip():
                profile_issues.append("IDENTITY_MEMBERSHIP_UNVERIFIED:profile.userId")
    file_ids=snapshot.get("file_bytes_verified_ids",[])
    if not isinstance(file_ids,list): raise ValueError("file_bytes_verified_ids must be an array.")
    confirmed=snapshot.get("practice_mapping_confirmed") is True
    verified=set(snapshot.get("file_bytes_verified_ids",[]))
    patient_index={}
    for patient in collections.get("patients",[]):
        if isinstance(patient,dict):
            patient_id=patient.get("_source_id") or patient.get("id")
            if isinstance(patient_id,str) and patient_id.strip():
                patient_index[patient_id]=patient.get("_practice_key")
    seen=set(); rows=[]
    existing=(old_crosswalk or {}).get("crosswalk",{})
    if not isinstance(existing,dict): raise ValueError("Crosswalk must contain an object named crosswalk.")
    crosswalk=dict(existing)
    reverse={}; invalid_crosswalk=set()
    for source_key,target_id in crosswalk.items():
        try: normalized=str(uuid.UUID(str(target_id)))
        except (ValueError,TypeError,AttributeError):
            invalid_crosswalk.add(source_key); continue
        reverse.setdefault(normalized,[]).append(source_key)
    for source_keys in reverse.values():
        if len(source_keys)>1: invalid_crosswalk.update(source_keys)
    for source_key in invalid_crosswalk: crosswalk.pop(source_key,None)
    for collection in COLLECTIONS:
        docs=collections.get(collection,[])
        if not isinstance(docs,list): raise ValueError(f"Collection {collection} must be an array.")
        for doc in docs:
            if not isinstance(doc,dict):
                rows.append({"collection":collection,"source_id":None,"proposed_uuid":None,"status":"REJECTED","reasons":["INVALID_DOCUMENT_SHAPE"]}); continue
            row=assess(collection,doc,patient_index,verified,confirmed,branch_crosswalk,profile_issues,identity_crosswalk,invalid_identity_keys); sid=row["source_id"]
            if sid:
                key=(collection,sid)
                if key in seen:
                    row["status"]="REJECTED"; row["reasons"]=sorted(set(row["reasons"]+["DUPLICATE_SOURCE_ID"]))
                seen.add(key); key_text=f"{collection}/{sid}"; old=crosswalk.get(key_text)
                if key_text in invalid_crosswalk:
                    row["status"]="REJECTED"; row["reasons"]=sorted(set(row["reasons"]+["CROSSWALK_UUID_CONFLICT"]))
                elif key_text in crosswalk:
                    row["proposed_uuid"]=str(uuid.UUID(str(crosswalk[key_text])))
                else:
                    proposed=row["proposed_uuid"]
                    if proposed in reverse and any(k!=key_text for k in reverse[proposed]):
                        row["status"]="REJECTED"; row["reasons"]=sorted(set(row["reasons"]+["CROSSWALK_UUID_CONFLICT"]))
                    else:
                        crosswalk[key_text]=proposed
                        reverse.setdefault(proposed,[]).append(key_text)
            rows.append(row)
    counts={c:len(collections.get(c,[])) for c in COLLECTIONS}
    statuses={s:sum(r["status"]==s for r in rows) for s in ("READY","REVIEW_REQUIRED","REJECTED")}
    return {"format_version":1,"mode":"OFFLINE_READ_ONLY","source_snapshot_sha256":hashlib.sha256(canonical(snapshot)).hexdigest(),
      "collection_counts":counts,"status_counts":statuses,"records":rows,"crosswalk":dict(sorted(crosswalk.items())),
      "safety":{"firebase_writes":False,"supabase_writes":False,"storage_uploads":False,"network_access":False,"source_files_modified":False}}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input",required=True,type=Path); p.add_argument("--output",required=True,type=Path)
    p.add_argument("--crosswalk",type=Path); p.add_argument("--crosswalk-output",type=Path); a=p.parse_args()
    snapshot=json.loads(a.input.read_text(encoding="utf-8"))
    old=json.loads(a.crosswalk.read_text(encoding="utf-8")) if a.crosswalk else None
    result=plan(snapshot,old); a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    if a.crosswalk_output:
        a.crosswalk_output.parent.mkdir(parents=True,exist_ok=True)
        a.crosswalk_output.write_text(json.dumps({"crosswalk":result["crosswalk"]},indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"status_counts":result["status_counts"],"report":str(a.output)},indent=2))
    return 0
if __name__=="__main__": sys.exit(main())
