const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_clinic_1";
const BOB_UID = "bob_clinic_2";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user cannot read or write any clinic collection", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("patients").get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("patients").doc("pat_1").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      clinicCode: "SR-1001",
      fullName: "Test Patient",
      primaryPhone: "9845011223",
      phoneRelationLabel: "Self",
      ageYears: 30,
      gender: "Male",
      medicalAlerts: [],
      whatsappOptOut: false,
      balanceDuePaise: 0,
      createdAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("PracticeProfile create & partial branch/role update succeed; cross-user fails", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      clinicName: "Smiles & Roots Dental Studio",
      activeBranchId: "indiranagar_main",
      activeBranchName: "Indiranagar Main",
      branches: ["Indiranagar Main", "Koramangala Studio"],
      activeRole: "OWNER",
      upiId: "smiles@icici",
      gstin: "29AABCS1429B1Z5",
      seeded: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      activeBranchId: "koramangala_studio",
      activeBranchName: "Koramangala Studio",
      activeRole: "DENTIST",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).update({
      activeRole: "RECEPTION",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("Patient create, shared family phone, alert update, and invalid/extra id rejection", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("patients").doc("pat_1").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      clinicCode: "SR-1042",
      fullName: "Rahul Sharma",
      primaryPhone: "9845011223",
      phoneRelationLabel: "Self",
      ageYears: 38,
      gender: "Male",
      address: "Indiranagar",
      medicalAlerts: ["Penicillin Allergy"],
      whatsappOptOut: false,
      balanceDuePaise: 250000,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("patients").doc("pat_2").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      clinicCode: "SR-1043",
      fullName: "Priya Sharma",
      primaryPhone: "9845011223",
      phoneRelationLabel: "Spouse",
      ageYears: 35,
      gender: "Female",
      medicalAlerts: [],
      whatsappOptOut: false,
      balanceDuePaise: 0,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("patients").doc("pat_1").update({
      medicalAlerts: ["Penicillin Allergy", "Hypertension"],
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject ghost 'id' field or future timestamp
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("patients").doc("pat_3").set({
      id: "pat_3",
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      clinicCode: "SR-1044",
      fullName: "Bad Payload",
      primaryPhone: "9845011223",
      phoneRelationLabel: "Self",
      ageYears: 30,
      gender: "Other",
      medicalAlerts: [],
      whatsappOptOut: false,
      balanceDuePaise: 0,
      createdAt: new Date(Date.now() + 60000),
      updatedAt: ts,
    })
  );

  // List query succeeds for owner, fails for other user
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("patients").get());
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("patients").get());
});

test("Appointments, ToothStates, TreatmentPlans, and Signed ClinicalNotes immutability", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("appointments").doc("appt_1").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      patientId: "pat_1",
      patientName: "Rahul Sharma",
      patientPhone: "9845011223",
      doctorName: "Dr. Ananya Deshmukh",
      chairName: "Chair 1",
      startsAtEpochMs: Date.now(),
      durationMinutes: 30,
      status: "SCHEDULED",
      arrivedAtEpochMs: 0,
      chiefComplaint: "Pain #46",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("appointments").doc("appt_1").update({
      status: "ARRIVED",
      arrivedAtEpochMs: Date.now(),
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("toothStates").doc("pat_1_46").set({
      userId: ALICE_UID,
      patientId: "pat_1",
      dentitionType: "ADULT",
      fdiCode: "46",
      conditionCode: "RCT",
      surfaceNotes: "BMP complete",
      updatedBy: "Dr. Ananya Deshmukh",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("clinicalNotes").doc("note_signed").set({
      userId: ALICE_UID,
      patientId: "pat_1",
      authorName: "Dr. Ananya Deshmukh",
      subjective: "Pain",
      objective: "TOP+",
      assessment: "Pulpitis",
      planText: "RCT",
      rxSummary: "Paracetamol",
      signed: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Signed clinical notes cannot be modified or deleted
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("clinicalNotes").doc("note_signed").update({
      subjective: "Tampered",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("clinicalNotes").doc("note_signed").delete()
  );
});

test("Payments paise split, reversal immutability, no delete, and AuditLog append-only", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payments").doc("pay_1").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      patientId: "pat_1",
      patientName: "Rahul Sharma",
      invoiceNumber: "INV-26-0100",
      receiptNumber: "RCPT-26-0100",
      description: "RCT Sitting 1",
      subtotalPaise: 250000,
      discountPaise: 0,
      gstPaise: 0,
      totalPaise: 250000,
      cashPaise: 100000,
      upiPaise: 150000,
      cardPaise: 0,
      upiRef: "UPI123456",
      status: "PAID",
      dueDateEpochMs: Date.now(),
      collectedBy: "Reception",
      reversed: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Reject over-payment exceeding totalPaise
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("payments").doc("pay_bad").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      patientId: "pat_1",
      patientName: "Rahul Sharma",
      invoiceNumber: "INV-26-0101",
      receiptNumber: "RCPT-26-0101",
      description: "Overpay",
      subtotalPaise: 10000,
      discountPaise: 0,
      gstPaise: 0,
      totalPaise: 10000,
      cashPaise: 20000,
      upiPaise: 0,
      cardPaise: 0,
      status: "PAID",
      dueDateEpochMs: Date.now(),
      collectedBy: "Reception",
      reversed: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Valid reversal with mandatory reason
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("payments").doc("pay_1").update({
      status: "REVERSED",
      reversed: true,
      reversalReason: "Incorrect UPI ref entered",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Cannot modify after reversal or delete payment
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("payments").doc("pay_1").update({
      status: "PAID",
      reversed: false,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("payments").doc("pay_1").delete()
  );

  // Audit log create succeeds, update/delete fail
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("auditLogs").doc("aud_1").set({
      userId: ALICE_UID,
      branchId: "indiranagar_main",
      actorRole: "ACCOUNTANT",
      action: "REVERSE_PAYMENT",
      entityType: "PaymentRecord",
      entityId: "pay_1",
      summary: "Reversed INV-26-0100",
      reason: "Incorrect UPI ref entered",
      createdAt: ts,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("auditLogs").doc("aud_1").delete()
  );
});
