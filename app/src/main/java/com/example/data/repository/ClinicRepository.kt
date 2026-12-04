package com.example.data.repository

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.example.R
import com.example.data.model.Appointment
import com.example.data.model.AppointmentStatus
import com.example.data.model.AuditLog
import com.example.data.model.ClinicalNote
import com.example.data.model.DentitionType
import com.example.data.model.InventoryItem
import com.example.data.model.LabCase
import com.example.data.model.LabCaseStatus
import com.example.data.model.Patient
import com.example.data.model.PatientFile
import com.example.data.model.PatientFileType
import com.example.data.model.PaymentRecord
import com.example.data.model.PaymentStatus
import com.example.data.model.PlanStatus
import com.example.data.model.PracticeProfile
import com.example.data.model.StaffRole
import com.example.data.model.ToothCondition
import com.example.data.model.ToothState
import com.example.data.model.TreatmentPlan
import com.example.data.model.branchIdForName
import com.example.data.remote.OperationType
import com.example.data.remote.handleFirestoreError
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.io.File
import java.io.FileOutputStream
import java.util.Calendar
import java.util.UUID

class ClinicRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private fun requireUserId(): String {
        return auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")
    }

    private fun userDoc(uid: String) = db.collection("users").document(uid)

    private inline fun <reified T> observeSubcollection(
        uid: String,
        subcollection: String
    ): Flow<List<T>> = flow {
        val currentUid = requireUserId()
        check(currentUid == uid) { "Signed-in user changed; refusing cross-user read." }
        val path = "users/$uid/$subcollection"
        emitAll(
            userDoc(uid).collection(subcollection)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(T::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeProfile(uid: String): Flow<PracticeProfile?> = flow {
        val currentUid = requireUserId()
        check(currentUid == uid)
        val path = "users/$uid"
        emitAll(
            userDoc(uid)
                .snapshots()
                .map { snapshot ->
                    if (snapshot.exists()) {
                        snapshot.toObject(
                            PracticeProfile::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    } else null
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    fun observePatients(uid: String): Flow<List<Patient>> = observeSubcollection(uid, "patients")
    fun observeAppointments(uid: String): Flow<List<Appointment>> = observeSubcollection(uid, "appointments")
    fun observeToothStates(uid: String): Flow<List<ToothState>> = observeSubcollection(uid, "toothStates")
    fun observeTreatmentPlans(uid: String): Flow<List<TreatmentPlan>> = observeSubcollection(uid, "treatmentPlans")
    fun observeClinicalNotes(uid: String): Flow<List<ClinicalNote>> = observeSubcollection(uid, "clinicalNotes")
    fun observePayments(uid: String): Flow<List<PaymentRecord>> = observeSubcollection(uid, "payments")
    fun observeLabCases(uid: String): Flow<List<LabCase>> = observeSubcollection(uid, "labCases")
    fun observeInventory(uid: String): Flow<List<InventoryItem>> = observeSubcollection(uid, "inventoryItems")
    fun observePatientFiles(uid: String): Flow<List<PatientFile>> = observeSubcollection(uid, "patientFiles")
    fun observeAuditLogs(uid: String): Flow<List<AuditLog>> = observeSubcollection(uid, "auditLogs")

    suspend fun ensureSeededPractice(uid: String): Result<Unit> {
        val profilePath = "users/$uid"
        return try {
            val currentUid = requireUserId()
            check(currentUid == uid)
            val snap = userDoc(uid).get().await()
            if (snap.exists() && snap.getBoolean("seeded") == true) {
                return Result.success(Unit)
            }

            val batch = db.batch()
            if (!snap.exists()) {
                val profilePayload = mapOf(
                    "userId" to uid,
                    "clinicName" to "Smiles & Roots Dental Studio",
                    "activeBranchId" to "indiranagar_main",
                    "activeBranchName" to "Indiranagar Main",
                    "branches" to listOf("Indiranagar Main", "Koramangala Studio"),
                    "activeRole" to StaffRole.OWNER.name,
                    "upiId" to "smilesdental@icici",
                    "gstin" to "29AABCS1429B1Z5",
                    "seeded" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                batch.set(userDoc(uid), profilePayload)
            } else {
                batch.update(
                    userDoc(uid),
                    mapOf("seeded" to true, "updatedAt" to FieldValue.serverTimestamp())
                )
            }

            val now = System.currentTimeMillis()
            val today9am = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, 9)
                set(Calendar.MINUTE, 30)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }.timeInMillis

            // Seed 4 realistic Indian patients (including shared family phone +91 98450 11223)
            val p1Id = "pat_rahul_sharma"
            val p2Id = "pat_priya_sharma"
            val p3Id = "pat_ramesh_kumar"
            val p4Id = "pat_anita_desai"

            val patientsCol = userDoc(uid).collection("patients")
            batch.set(
                patientsCol.document(p1Id),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "clinicCode" to "SR-1042",
                    "fullName" to "Rahul Sharma",
                    "primaryPhone" to "9845011223",
                    "phoneRelationLabel" to "Self",
                    "ageYears" to 38L,
                    "gender" to "Male",
                    "address" to "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru",
                    "emergencyContact" to "Priya Sharma (+91 98450 11223)",
                    "medicalAlerts" to listOf("Penicillin Allergy", "Hypertension"),
                    "whatsappOptOut" to false,
                    "balanceDuePaise" to 250000L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                patientsCol.document(p2Id),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "clinicCode" to "SR-1043",
                    "fullName" to "Priya Sharma",
                    "primaryPhone" to "9845011223",
                    "phoneRelationLabel" to "Spouse (Rahul)",
                    "ageYears" to 35L,
                    "gender" to "Female",
                    "address" to "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru",
                    "emergencyContact" to "Rahul Sharma (+91 98450 11223)",
                    "medicalAlerts" to emptyList<String>(),
                    "whatsappOptOut" to false,
                    "balanceDuePaise" to 0L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                patientsCol.document(p3Id),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "clinicCode" to "SR-1018",
                    "fullName" to "Ramesh Kumar",
                    "primaryPhone" to "9900123456",
                    "phoneRelationLabel" to "Self",
                    "ageYears" to 54L,
                    "gender" to "Male",
                    "address" to "Domlur Layout, Bengaluru",
                    "emergencyContact" to "Suresh Kumar (+91 99001 99881)",
                    "medicalAlerts" to listOf("Type 2 Diabetes", "Blood Thinners (Aspirin)"),
                    "whatsappOptOut" to false,
                    "balanceDuePaise" to 2000000L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                patientsCol.document(p4Id),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "clinicCode" to "SR-1031",
                    "fullName" to "Anita Desai",
                    "primaryPhone" to "9880445566",
                    "phoneRelationLabel" to "Self",
                    "ageYears" to 42L,
                    "gender" to "Female",
                    "address" to "Koramangala 4th Block, Bengaluru",
                    "emergencyContact" to "Meera Desai (+91 98804 11122)",
                    "medicalAlerts" to listOf("Latex Sensitivity"),
                    "whatsappOptOut" to false,
                    "balanceDuePaise" to 0L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Appointments (Arrived waiting > 15 mins, In Treatment, Scheduled)
            val apptsCol = userDoc(uid).collection("appointments")
            batch.set(
                apptsCol.document("appt_1"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p1Id,
                    "patientName" to "Rahul Sharma",
                    "patientPhone" to "9845011223",
                    "doctorName" to "Dr. Ananya Deshmukh (MDS Endo)",
                    "chairName" to "Chair 1",
                    "startsAtEpochMs" to today9am,
                    "durationMinutes" to 45L,
                    "status" to AppointmentStatus.ARRIVED.name,
                    "arrivedAtEpochMs" to (now - 22L * 60_000L),
                    "chiefComplaint" to "RCT Sitting 2 (#46) - mild percussion sensitivity",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                apptsCol.document("appt_2"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p3Id,
                    "patientName" to "Ramesh Kumar",
                    "patientPhone" to "9900123456",
                    "doctorName" to "Dr. Vikram Mehta (MDS Prostho)",
                    "chairName" to "Chair 2",
                    "startsAtEpochMs" to (today9am + 60L * 60_000L),
                    "durationMinutes" to 60L,
                    "status" to AppointmentStatus.IN_TREATMENT.name,
                    "arrivedAtEpochMs" to (now - 35L * 60_000L),
                    "chiefComplaint" to "Full Mouth Rehab - Lower Arch Trial & Instalment #2",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                apptsCol.document("appt_3"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p4Id,
                    "patientName" to "Anita Desai",
                    "patientPhone" to "9880445566",
                    "doctorName" to "Dr. Vikram Mehta (MDS Prostho)",
                    "chairName" to "Chair 2",
                    "startsAtEpochMs" to (today9am + 150L * 60_000L),
                    "durationMinutes" to 30L,
                    "status" to AppointmentStatus.SCHEDULED.name,
                    "arrivedAtEpochMs" to 0L,
                    "chiefComplaint" to "Zirconia Crown Cementation (#21)",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                apptsCol.document("appt_4"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p2Id,
                    "patientName" to "Priya Sharma",
                    "patientPhone" to "9845011223",
                    "doctorName" to "Dr. Kavya Nair (BDS General)",
                    "chairName" to "Chair 1",
                    "startsAtEpochMs" to (today9am + 240L * 60_000L),
                    "durationMinutes" to 30L,
                    "status" to AppointmentStatus.SCHEDULED.name,
                    "arrivedAtEpochMs" to 0L,
                    "chiefComplaint" to "Ultrasonic Scaling & Oral Prophylaxis",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Tooth states
            val toothCol = userDoc(uid).collection("toothStates")
            batch.set(
                toothCol.document("${p1Id}_46"),
                mapOf(
                    "userId" to uid,
                    "patientId" to p1Id,
                    "dentitionType" to DentitionType.ADULT.name,
                    "fdiCode" to "46",
                    "conditionCode" to ToothCondition.RCT.name,
                    "surfaceNotes" to "Mesio-occlusal caries involving pulp; BMP complete, Ca(OH)2 dressed",
                    "updatedBy" to "Dr. Ananya Deshmukh",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                toothCol.document("${p1Id}_36"),
                mapOf(
                    "userId" to uid,
                    "patientId" to p1Id,
                    "dentitionType" to DentitionType.ADULT.name,
                    "fdiCode" to "36",
                    "conditionCode" to ToothCondition.CARIES.name,
                    "surfaceNotes" to "Occlusal pit caries - advise composite restoration",
                    "updatedBy" to "Dr. Ananya Deshmukh",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                toothCol.document("${p4Id}_21"),
                mapOf(
                    "userId" to uid,
                    "patientId" to p4Id,
                    "dentitionType" to DentitionType.ADULT.name,
                    "fdiCode" to "21",
                    "conditionCode" to ToothCondition.CROWN.name,
                    "surfaceNotes" to "Zirconia crown prep done, shade A2",
                    "updatedBy" to "Dr. Vikram Mehta",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Treatment plans
            val plansCol = userDoc(uid).collection("treatmentPlans")
            batch.set(
                plansCol.document("plan_rahul_rct"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p1Id,
                    "patientName" to "Rahul Sharma",
                    "doctorName" to "Dr. Ananya Deshmukh",
                    "title" to "RCT + Zirconia Crown (#46)",
                    "fdiCode" to "46",
                    "procedureName" to "Root Canal Treatment (RCT - Molar)",
                    "unitFeePaise" to 750000L,
                    "gstBps" to 0L,
                    "sittingsPlanned" to 3L,
                    "sittingsCompleted" to 1L,
                    "status" to PlanStatus.ACTIVE.name,
                    "consentSignedBy" to "Rahul Sharma",
                    "consentSignedAtEpochMs" to (now - 3L * 86_400_000L),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                plansCol.document("plan_ramesh_fmr"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p3Id,
                    "patientName" to "Ramesh Kumar",
                    "doctorName" to "Dr. Vikram Mehta",
                    "title" to "Full Mouth Rehabilitation (Lower Arch)",
                    "fdiCode" to "46-36",
                    "procedureName" to "Implant + Zirconia Bridge",
                    "unitFeePaise" to 6000000L,
                    "gstBps" to 0L,
                    "sittingsPlanned" to 4L,
                    "sittingsCompleted" to 2L,
                    "status" to PlanStatus.ACTIVE.name,
                    "consentSignedBy" to "Ramesh Kumar",
                    "consentSignedAtEpochMs" to (now - 10L * 86_400_000L),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Clinical note
            val notesCol = userDoc(uid).collection("clinicalNotes")
            batch.set(
                notesCol.document("note_rahul_1"),
                mapOf(
                    "userId" to uid,
                    "patientId" to p1Id,
                    "appointmentId" to "appt_1",
                    "authorName" to "Dr. Ananya Deshmukh",
                    "subjective" to "Patient reported throbbing pain in lower right back tooth for 4 days, worse on hot drinks.",
                    "objective" to "46 deep mesio-occlusal caries, tender to vertical percussion. RVG shows widening of PDL.",
                    "assessment" to "Symptomatic irreversible pulpitis w.r.t #46. Note: Penicillin allergy.",
                    "planText" to "Access opening done under 2% Lignocaine w/o adrenaline. 3 canals located (MB 19.5, ML 19.0, D 20.5). Ca(OH)2 dressing placed.",
                    "rxSummary" to "Tab. Clindamycin 300mg (1-0-1 × 5d) + Tab. Zerodol-SP (1-0-1 × 3d) + Tab. Pan-40 (1-0-0 × 5d)",
                    "signed" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Payments (Due Instalment + Paid Receipt)
            val payCol = userDoc(uid).collection("payments")
            batch.set(
                payCol.document("pay_ramesh_due"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p3Id,
                    "patientName" to "Ramesh Kumar",
                    "invoiceNumber" to "INV-26-0104",
                    "receiptNumber" to "",
                    "description" to "FMR Instalment 2 of 3 (Lower Arch Trial)",
                    "subtotalPaise" to 2000000L,
                    "discountPaise" to 0L,
                    "gstPaise" to 0L,
                    "totalPaise" to 2000000L,
                    "cashPaise" to 0L,
                    "upiPaise" to 0L,
                    "cardPaise" to 0L,
                    "status" to PaymentStatus.DUE.name,
                    "dueDateEpochMs" to now,
                    "collectedBy" to "Reception",
                    "reversed" to false,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                payCol.document("pay_rahul_paid"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p1Id,
                    "patientName" to "Rahul Sharma",
                    "invoiceNumber" to "INV-26-0098",
                    "receiptNumber" to "RCPT-26-0098",
                    "description" to "Consultation + RCT Sitting 1 (#46)",
                    "subtotalPaise" to 280000L,
                    "discountPaise" to 0L,
                    "gstPaise" to 0L,
                    "totalPaise" to 280000L,
                    "cashPaise" to 80000L,
                    "upiPaise" to 200000L,
                    "cardPaise" to 0L,
                    "upiRef" to "UPI4321987611",
                    "status" to PaymentStatus.PAID.name,
                    "dueDateEpochMs" to (now - 3L * 86_400_000L),
                    "collectedBy" to "Reception",
                    "reversed" to false,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Lab cases (1 overdue for Anita Desai #21, 1 sent)
            val labsCol = userDoc(uid).collection("labCases")
            batch.set(
                labsCol.document("lab_anita_21"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p4Id,
                    "patientName" to "Anita Desai",
                    "fdiCode" to "21",
                    "vendorName" to "Apex Dental Lab",
                    "workType" to "Monolithic Zirconia Crown",
                    "shade" to "A2",
                    "sentAtEpochMs" to (now - 6L * 86_400_000L),
                    "dueAtEpochMs" to (now - 1L * 86_400_000L),
                    "status" to LabCaseStatus.SENT.name,
                    "notes" to "High translucency anterior aesthetic finish",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                labsCol.document("lab_ramesh_bridge"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "patientId" to p3Id,
                    "patientName" to "Ramesh Kumar",
                    "fdiCode" to "46-36",
                    "vendorName" to "DentCare Ceramic Studio",
                    "workType" to "Cobalt-Chrome Framework Trial",
                    "shade" to "A3",
                    "sentAtEpochMs" to (now - 2L * 86_400_000L),
                    "dueAtEpochMs" to (now + 2L * 86_400_000L),
                    "status" to LabCaseStatus.RECEIVED.name,
                    "notes" to "Verified margin fit on cast",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Inventory items (2 low stock, 2 healthy)
            val invCol = userDoc(uid).collection("inventoryItems")
            batch.set(
                invCol.document("inv_lignocaine"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "name" to "Lignocaine 2% Cartridges",
                    "category" to "Anaesthetics",
                    "unit" to "Boxes",
                    "currentQty" to 2L,
                    "minThresholdQty" to 5L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                invCol.document("inv_gloves"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "name" to "Nitrile Exam Gloves (M)",
                    "category" to "Consumables",
                    "unit" to "Boxes",
                    "currentQty" to 3L,
                    "minThresholdQty" to 8L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(
                invCol.document("inv_composite"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "name" to "Nano-Hybrid Composite Syringe (A2)",
                    "category" to "Restorative",
                    "unit" to "Syringes",
                    "currentQty" to 12L,
                    "minThresholdQty" to 4L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )

            // Initial audit log
            batch.set(
                userDoc(uid).collection("auditLogs").document("audit_init"),
                mapOf(
                    "userId" to uid,
                    "branchId" to "indiranagar_main",
                    "actorRole" to StaffRole.OWNER.name,
                    "action" to "PRACTICE_INITIALIZED",
                    "entityType" to "PracticeProfile",
                    "entityId" to uid,
                    "summary" to "Initialized Smiles & Roots Dental Studio workspace",
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )

            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, profilePath)
            Result.failure(e)
        }
    }

    suspend fun switchBranchAndRole(
        uid: String,
        branchName: String? = null,
        role: StaffRole? = null,
        clinicName: String? = null,
        upiId: String? = null
    ): Result<Unit> {
        val path = "users/$uid"
        return try {
            val currentUid = requireUserId()
            check(currentUid == uid)
            val updates = mutableMapOf<String, Any>(
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (branchName != null) {
                updates["activeBranchName"] = branchName.take(100)
                updates["activeBranchId"] = branchIdForName(branchName).take(64)
            }
            if (role != null) {
                updates["activeRole"] = role.name
            }
            if (clinicName != null && clinicName.isNotBlank()) {
                updates["clinicName"] = clinicName.trim().take(120)
            }
            if (upiId != null) {
                updates["upiId"] = upiId.trim().take(100)
            }
            userDoc(uid).update(updates).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun registerPatient(
        uid: String,
        branchId: String,
        fullName: String,
        primaryPhone: String,
        phoneRelationLabel: String,
        ageYears: Long,
        gender: String,
        address: String,
        medicalAlerts: List<String>,
        actorRole: StaffRole
    ): Result<String> {
        val patientId = "pat_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/patients/$patientId"
        return try {
            val currentUid = requireUserId()
            check(currentUid == uid)
            require(fullName.isNotBlank()) { "Patient name is required" }
            val cleanPhone = primaryPhone.filter { it.isDigit() || it == '+' }.take(24)
            require(cleanPhone.length >= 5) { "Valid phone number is required" }

            val code = "SR-${(1050..9999).random()}"
            val payload = mapOf(
                "userId" to uid,
                "branchId" to branchId,
                "clinicCode" to code,
                "fullName" to fullName.trim().take(120),
                "primaryPhone" to cleanPhone,
                "phoneRelationLabel" to phoneRelationLabel.ifBlank { "Self" }.take(40),
                "ageYears" to ageYears.coerceIn(0L, 130L),
                "gender" to if (gender in listOf("Female", "Male", "Other")) gender else "Female",
                "address" to address.trim().take(300),
                "medicalAlerts" to medicalAlerts.take(15),
                "whatsappOptOut" to false,
                "balanceDuePaise" to 0L,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            userDoc(uid).collection("patients").document(patientId).set(payload).await()
            logAudit(uid, branchId, actorRole, "CREATE_PATIENT", "Patient", patientId, "Registered ${fullName.trim()} ($cleanPhone)")
            Result.success(patientId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun updatePatientMedicalAlerts(
        uid: String,
        patientId: String,
        alerts: List<String>,
        branchId: String,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/patients/$patientId"
        return try {
            requireUserId()
            userDoc(uid).collection("patients").document(patientId)
                .update(
                    mapOf(
                        "medicalAlerts" to alerts.take(15),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(uid, branchId, actorRole, "UPDATE_ALERTS", "Patient", patientId, "Updated medical alerts: ${alerts.joinToString()}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    fun findAppointmentConflicts(
        existing: List<Appointment>,
        branchId: String,
        doctorName: String,
        chairName: String,
        startsAtEpochMs: Long,
        durationMinutes: Long,
        ignoreAppointmentId: String? = null
    ): List<Appointment> {
        val newEnd = startsAtEpochMs + durationMinutes * 60_000L
        return existing.filter { appt ->
            appt.id != ignoreAppointmentId &&
                appt.branchId == branchId &&
                appt.status != AppointmentStatus.CANCELLED.name &&
                appt.status != AppointmentStatus.NO_SHOW.name &&
                (appt.doctorName == doctorName || appt.chairName == chairName)
        }.filter { appt ->
            val apptEnd = appt.startsAtEpochMs + appt.durationMinutes * 60_000L
            startsAtEpochMs < apptEnd && newEnd > appt.startsAtEpochMs
        }
    }

    suspend fun createAppointment(
        uid: String,
        branchId: String,
        patient: Patient,
        doctorName: String,
        chairName: String,
        startsAtEpochMs: Long,
        durationMinutes: Long,
        chiefComplaint: String,
        conflictOverrideReason: String,
        actorRole: StaffRole
    ): Result<String> {
        val apptId = "appt_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/appointments/$apptId"
        return try {
            requireUserId()
            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "branchId" to branchId,
                "patientId" to patient.id,
                "patientName" to patient.fullName.take(120),
                "patientPhone" to patient.primaryPhone.take(24),
                "doctorName" to doctorName.take(100),
                "chairName" to chairName.take(60),
                "startsAtEpochMs" to startsAtEpochMs,
                "durationMinutes" to durationMinutes.coerceIn(5L, 480L),
                "status" to AppointmentStatus.SCHEDULED.name,
                "arrivedAtEpochMs" to 0L,
                "chiefComplaint" to chiefComplaint.trim().take(300),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (conflictOverrideReason.isNotBlank()) {
                payload["conflictOverrideReason"] = conflictOverrideReason.trim().take(200)
            }
            userDoc(uid).collection("appointments").document(apptId).set(payload).await()
            logAudit(uid, branchId, actorRole, "BOOK_APPOINTMENT", "Appointment", apptId, "Booked ${patient.fullName} with $doctorName")
            Result.success(apptId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun updateAppointmentStatus(
        uid: String,
        appointment: Appointment,
        newStatus: AppointmentStatus,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/appointments/${appointment.id}"
        return try {
            requireUserId()
            val arrivedAt = if (newStatus == AppointmentStatus.ARRIVED && appointment.arrivedAtEpochMs == 0L) {
                System.currentTimeMillis()
            } else {
                appointment.arrivedAtEpochMs
            }
            userDoc(uid).collection("appointments").document(appointment.id)
                .update(
                    mapOf(
                        "status" to newStatus.name,
                        "arrivedAtEpochMs" to arrivedAt,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(
                uid,
                appointment.branchId,
                actorRole,
                "APPOINTMENT_${newStatus.name}",
                "Appointment",
                appointment.id,
                "${appointment.patientName} marked ${newStatus.label}"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun rescheduleAppointment(
        uid: String,
        appointment: Appointment,
        newStartEpochMs: Long,
        newDoctorName: String,
        newChairName: String,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/appointments/${appointment.id}"
        return try {
            requireUserId()
            userDoc(uid).collection("appointments").document(appointment.id)
                .update(
                    mapOf(
                        "startsAtEpochMs" to newStartEpochMs,
                        "doctorName" to newDoctorName.take(100),
                        "chairName" to newChairName.take(60),
                        "status" to AppointmentStatus.SCHEDULED.name,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(
                uid,
                appointment.branchId,
                actorRole,
                "RESCHEDULE_APPOINTMENT",
                "Appointment",
                appointment.id,
                "Rescheduled ${appointment.patientName} to $newDoctorName ($newChairName)"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun upsertToothState(
        uid: String,
        patientId: String,
        dentitionType: DentitionType,
        fdiCode: String,
        condition: ToothCondition,
        surfaceNotes: String,
        updatedBy: String,
        branchId: String,
        actorRole: StaffRole
    ): Result<Unit> {
        val docId = "${patientId}_$fdiCode"
        val path = "users/$uid/toothStates/$docId"
        return try {
            requireUserId()
            val ref = userDoc(uid).collection("toothStates").document(docId)
            val snap = ref.get().await()
            if (snap.exists()) {
                ref.update(
                    mapOf(
                        "dentitionType" to dentitionType.name,
                        "conditionCode" to condition.name,
                        "surfaceNotes" to surfaceNotes.trim().take(500),
                        "updatedBy" to updatedBy.take(100),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            } else {
                ref.set(
                    mapOf(
                        "userId" to uid,
                        "patientId" to patientId,
                        "dentitionType" to dentitionType.name,
                        "fdiCode" to fdiCode.take(4),
                        "conditionCode" to condition.name,
                        "surfaceNotes" to surfaceNotes.trim().take(500),
                        "updatedBy" to updatedBy.take(100),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            logAudit(uid, branchId, actorRole, "CHART_TOOTH", "ToothState", docId, "Tooth #$fdiCode set to ${condition.label}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun createTreatmentPlan(
        uid: String,
        branchId: String,
        patient: Patient,
        doctorName: String,
        title: String,
        fdiCode: String,
        procedureName: String,
        unitFeePaise: Long,
        gstBps: Long,
        sittingsPlanned: Long,
        consentSignedBy: String,
        actorRole: StaffRole
    ): Result<String> {
        val planId = "plan_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/treatmentPlans/$planId"
        return try {
            requireUserId()
            val signed = consentSignedBy.isNotBlank()
            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "branchId" to branchId,
                "patientId" to patient.id,
                "patientName" to patient.fullName.take(120),
                "doctorName" to doctorName.take(100),
                "title" to title.trim().take(160),
                "fdiCode" to fdiCode.trim().ifBlank { "Full" }.take(12),
                "procedureName" to procedureName.trim().take(120),
                "unitFeePaise" to unitFeePaise.coerceIn(0L, 1_000_000_000L),
                "gstBps" to gstBps.coerceIn(0L, 2800L),
                "sittingsPlanned" to sittingsPlanned.coerceIn(1L, 50L),
                "sittingsCompleted" to 0L,
                "status" to if (signed) PlanStatus.ACTIVE.name else PlanStatus.PROPOSED.name,
                "consentSignedAtEpochMs" to if (signed) System.currentTimeMillis() else 0L,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (signed) {
                payload["consentSignedBy"] = consentSignedBy.trim().take(120)
            }
            userDoc(uid).collection("treatmentPlans").document(planId).set(payload).await()
            logAudit(uid, branchId, actorRole, "CREATE_PLAN", "TreatmentPlan", planId, "Plan $title for ${patient.fullName}")
            Result.success(planId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun advancePlanSittingAndConsent(
        uid: String,
        plan: TreatmentPlan,
        consentSignedBy: String? = null,
        incrementSitting: Boolean = true,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/treatmentPlans/${plan.id}"
        return try {
            requireUserId()
            val newCompleted = if (incrementSitting) {
                (plan.sittingsCompleted + 1L).coerceAtMost(plan.sittingsPlanned)
            } else {
                plan.sittingsCompleted
            }
            val newStatus = when {
                newCompleted >= plan.sittingsPlanned -> PlanStatus.COMPLETED.name
                consentSignedBy != null || plan.status == PlanStatus.ACTIVE.name -> PlanStatus.ACTIVE.name
                else -> plan.status
            }
            val updates = mutableMapOf<String, Any>(
                "sittingsCompleted" to newCompleted,
                "status" to newStatus,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!consentSignedBy.isNullOrBlank()) {
                updates["consentSignedBy"] = consentSignedBy.trim().take(120)
                updates["consentSignedAtEpochMs"] = System.currentTimeMillis()
            }
            userDoc(uid).collection("treatmentPlans").document(plan.id).update(updates).await()
            logAudit(uid, plan.branchId, actorRole, "UPDATE_PLAN", "TreatmentPlan", plan.id, "${plan.title}: sitting $newCompleted/${plan.sittingsPlanned}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun saveClinicalNote(
        uid: String,
        patientId: String,
        appointmentId: String?,
        authorName: String,
        subjective: String,
        objective: String,
        assessment: String,
        planText: String,
        rxSummary: String,
        signed: Boolean,
        parentNoteId: String? = null,
        branchId: String,
        actorRole: StaffRole
    ): Result<String> {
        val noteId = "note_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/clinicalNotes/$noteId"
        return try {
            requireUserId()
            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "patientId" to patientId,
                "authorName" to authorName.take(100),
                "subjective" to subjective.trim().take(2000),
                "objective" to objective.trim().take(2000),
                "assessment" to assessment.trim().take(2000),
                "planText" to planText.trim().take(2000),
                "rxSummary" to rxSummary.trim().take(2000),
                "signed" to signed,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!appointmentId.isNullOrBlank()) {
                payload["appointmentId"] = appointmentId.take(128)
            }
            if (!parentNoteId.isNullOrBlank()) {
                payload["parentNoteId"] = parentNoteId.take(128)
            }
            userDoc(uid).collection("clinicalNotes").document(noteId).set(payload).await()
            val actionName = if (!parentNoteId.isNullOrBlank()) "ADD_NOTE_ADDENDUM" else "CREATE_CLINICAL_NOTE"
            logAudit(uid, branchId, actorRole, actionName, "ClinicalNote", noteId, "SOAP note saved (signed=$signed)")
            Result.success(noteId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun createInvoiceAndCollectPayment(
        uid: String,
        branchId: String,
        patient: Patient,
        description: String,
        subtotalPaise: Long,
        discountPaise: Long,
        gstBps: Long,
        cashPaise: Long,
        upiPaise: Long,
        cardPaise: Long,
        upiRef: String,
        collectedBy: String,
        actorRole: StaffRole
    ): Result<String> {
        val paymentId = "pay_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/payments/$paymentId"
        return try {
            requireUserId()
            val safeSubtotal = subtotalPaise.coerceAtLeast(0L)
            val safeDiscount = discountPaise.coerceIn(0L, safeSubtotal)
            val taxable = safeSubtotal - safeDiscount
            val gstPaise = (taxable * gstBps.coerceIn(0L, 2800L)) / 10000L
            val totalPaise = taxable + gstPaise
            val paidNow = cashPaise.coerceAtLeast(0L) + upiPaise.coerceAtLeast(0L) + cardPaise.coerceAtLeast(0L)
            require(paidNow <= totalPaise) { "Split tender sum cannot exceed invoice total." }

            val status = when {
                paidNow == 0L -> PaymentStatus.DUE
                paidNow < totalPaise -> PaymentStatus.PARTIAL
                else -> PaymentStatus.PAID
            }
            val seq = (1000..9999).random()
            val invoiceNumber = "INV-26-$seq"
            val receiptNumber = if (paidNow > 0L) "RCPT-26-$seq" else ""

            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "branchId" to branchId,
                "patientId" to patient.id,
                "patientName" to patient.fullName.take(120),
                "invoiceNumber" to invoiceNumber,
                "receiptNumber" to receiptNumber,
                "description" to description.trim().take(240),
                "subtotalPaise" to safeSubtotal,
                "discountPaise" to safeDiscount,
                "gstPaise" to gstPaise,
                "totalPaise" to totalPaise,
                "cashPaise" to cashPaise.coerceAtLeast(0L),
                "upiPaise" to upiPaise.coerceAtLeast(0L),
                "cardPaise" to cardPaise.coerceAtLeast(0L),
                "status" to status.name,
                "dueDateEpochMs" to System.currentTimeMillis(),
                "collectedBy" to collectedBy.take(100),
                "reversed" to false,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (upiRef.isNotBlank()) {
                payload["upiRef"] = upiRef.trim().take(80)
            }

            val batch = db.batch()
            batch.set(userDoc(uid).collection("payments").document(paymentId), payload)
            val remainingDue = (totalPaise - paidNow).coerceAtLeast(0L)
            if (remainingDue > 0L) {
                batch.update(
                    userDoc(uid).collection("patients").document(patient.id),
                    mapOf(
                        "balanceDuePaise" to (patient.balanceDuePaise + remainingDue),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }
            batch.commit().await()
            logAudit(uid, branchId, actorRole, "ISSUE_INVOICE", "PaymentRecord", paymentId, "$invoiceNumber ₹${totalPaise / 100} ($status)")
            Result.success(paymentId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun settleDuePayment(
        uid: String,
        payment: PaymentRecord,
        patient: Patient?,
        addCashPaise: Long,
        addUpiPaise: Long,
        addCardPaise: Long,
        upiRef: String,
        collectedBy: String,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/payments/${payment.id}"
        return try {
            requireUserId()
            require(!payment.reversed) { "Cannot settle a reversed receipt." }
            val newCash = payment.cashPaise + addCashPaise.coerceAtLeast(0L)
            val newUpi = payment.upiPaise + addUpiPaise.coerceAtLeast(0L)
            val newCard = payment.cardPaise + addCardPaise.coerceAtLeast(0L)
            val totalPaid = newCash + newUpi + newCard
            require(totalPaid <= payment.totalPaise) { "Payment exceeds invoice total." }

            val newStatus = if (totalPaid >= payment.totalPaise) PaymentStatus.PAID else PaymentStatus.PARTIAL
            val receiptNumber = payment.receiptNumber.ifBlank { "RCPT-${payment.invoiceNumber.removePrefix("INV-")}" }

            val updates = mutableMapOf<String, Any>(
                "receiptNumber" to receiptNumber,
                "cashPaise" to newCash,
                "upiPaise" to newUpi,
                "cardPaise" to newCard,
                "status" to newStatus.name,
                "collectedBy" to collectedBy.take(100),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (upiRef.isNotBlank()) {
                updates["upiRef"] = upiRef.trim().take(80)
            }

            val batch = db.batch()
            batch.update(userDoc(uid).collection("payments").document(payment.id), updates)
            if (patient != null) {
                val deltaPaid = (addCashPaise + addUpiPaise + addCardPaise).coerceAtLeast(0L)
                val nextDue = (patient.balanceDuePaise - deltaPaid).coerceAtLeast(0L)
                batch.update(
                    userDoc(uid).collection("patients").document(patient.id),
                    mapOf("balanceDuePaise" to nextDue, "updatedAt" to FieldValue.serverTimestamp())
                )
            }
            batch.commit().await()
            logAudit(uid, payment.branchId, actorRole, "COLLECT_PAYMENT", "PaymentRecord", payment.id, "Collected against ${payment.invoiceNumber} ($receiptNumber)")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun reversePayment(
        uid: String,
        payment: PaymentRecord,
        reason: String,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/payments/${payment.id}"
        return try {
            requireUserId()
            require(reason.trim().length >= 3) { "Mandatory reversal reason (min 3 chars) required." }
            require(!payment.reversed) { "Payment already reversed." }
            userDoc(uid).collection("payments").document(payment.id)
                .update(
                    mapOf(
                        "status" to PaymentStatus.REVERSED.name,
                        "reversed" to true,
                        "reversalReason" to reason.trim().take(300),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(uid, payment.branchId, actorRole, "REVERSE_PAYMENT", "PaymentRecord", payment.id, "Reversed ${payment.invoiceNumber}", reason.trim())
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun createLabCase(
        uid: String,
        branchId: String,
        patient: Patient,
        fdiCode: String,
        vendorName: String,
        workType: String,
        shade: String,
        dueInDays: Long,
        notes: String,
        actorRole: StaffRole
    ): Result<String> {
        val labId = "lab_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/labCases/$labId"
        return try {
            requireUserId()
            val now = System.currentTimeMillis()
            val due = now + dueInDays.coerceIn(1L, 60L) * 86_400_000L
            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "branchId" to branchId,
                "patientId" to patient.id,
                "patientName" to patient.fullName.take(120),
                "fdiCode" to fdiCode.trim().ifBlank { "21" }.take(12),
                "vendorName" to vendorName.trim().take(120),
                "workType" to workType.trim().take(120),
                "shade" to shade.trim().ifBlank { "A2" }.take(32),
                "sentAtEpochMs" to now,
                "dueAtEpochMs" to due,
                "status" to LabCaseStatus.SENT.name,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (notes.isNotBlank()) {
                payload["notes"] = notes.trim().take(500)
            }
            userDoc(uid).collection("labCases").document(labId).set(payload).await()
            logAudit(uid, branchId, actorRole, "CREATE_LAB_CASE", "LabCase", labId, "$workType (#$fdiCode) -> $vendorName")
            Result.success(labId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun updateLabStatus(
        uid: String,
        labCase: LabCase,
        newStatus: LabCaseStatus,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/labCases/${labCase.id}"
        return try {
            requireUserId()
            userDoc(uid).collection("labCases").document(labCase.id)
                .update(
                    mapOf(
                        "status" to newStatus.name,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(uid, labCase.branchId, actorRole, "LAB_${newStatus.name}", "LabCase", labCase.id, "${labCase.patientName} ${labCase.workType} -> ${newStatus.label}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun adjustInventoryQty(
        uid: String,
        item: InventoryItem,
        delta: Long,
        actorRole: StaffRole
    ): Result<Unit> {
        val path = "users/$uid/inventoryItems/${item.id}"
        return try {
            requireUserId()
            val nextQty = (item.currentQty + delta).coerceIn(0L, 1_000_000L)
            userDoc(uid).collection("inventoryItems").document(item.id)
                .update(
                    mapOf(
                        "currentQty" to nextQty,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            logAudit(uid, item.branchId, actorRole, "ADJUST_STOCK", "InventoryItem", item.id, "${item.name}: ${item.currentQty} -> $nextQty ${item.unit}")
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun addInventoryItem(
        uid: String,
        branchId: String,
        name: String,
        category: String,
        unit: String,
        currentQty: Long,
        minThresholdQty: Long,
        actorRole: StaffRole
    ): Result<String> {
        val itemId = "inv_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/inventoryItems/$itemId"
        return try {
            requireUserId()
            userDoc(uid).collection("inventoryItems").document(itemId).set(
                mapOf(
                    "userId" to uid,
                    "branchId" to branchId,
                    "name" to name.trim().take(120),
                    "category" to category.trim().ifBlank { "Consumables" }.take(60),
                    "unit" to unit.trim().ifBlank { "Units" }.take(30),
                    "currentQty" to currentQty.coerceIn(0L, 1_000_000L),
                    "minThresholdQty" to minThresholdQty.coerceIn(0L, 100_000L),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            logAudit(uid, branchId, actorRole, "ADD_INVENTORY_ITEM", "InventoryItem", itemId, "Added $name ($currentQty $unit)")
            Result.success(itemId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun attachPatientPhotoFile(
        context: Context,
        uid: String,
        patientId: String,
        sourceUri: Uri,
        fileType: PatientFileType,
        notes: String,
        branchId: String,
        actorRole: StaffRole
    ): Result<String> {
        val fileId = "file_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val path = "users/$uid/patientFiles/$fileId"
        return try {
            requireUserId()
            val resolver = context.contentResolver
            var displayName = "${fileType.name.lowercase()}_${System.currentTimeMillis()}.jpg"
            resolver.query(sourceUri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) {
                        displayName = cursor.getString(idx) ?: displayName
                    }
                }
            }

            val destDir = File(context.filesDir, "patient_attachments").apply { mkdirs() }
            val destFile = File(destDir, "${fileId}.jpg")
            resolver.openInputStream(sourceUri)?.use { input ->
                FileOutputStream(destFile).use { output ->
                    input.copyTo(output)
                }
            } ?: error("Could not open selected image.")

            val sizeBytes = destFile.length()
            val payload = mutableMapOf<String, Any>(
                "userId" to uid,
                "patientId" to patientId,
                "fileName" to displayName.take(160),
                "fileType" to fileType.name,
                "localUri" to Uri.fromFile(destFile).toString().take(500),
                "sizeBytes" to sizeBytes,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (notes.isNotBlank()) {
                payload["notes"] = notes.trim().take(300)
            }
            userDoc(uid).collection("patientFiles").document(fileId).set(payload).await()
            logAudit(uid, branchId, actorRole, "ATTACH_FILE", "PatientFile", fileId, "Attached ${fileType.label}: $displayName")
            Result.success(fileId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    private suspend fun logAudit(
        uid: String,
        branchId: String,
        actorRole: StaffRole,
        action: String,
        entityType: String,
        entityId: String,
        summary: String,
        reason: String = ""
    ) {
        val logId = "aud_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val payload = mutableMapOf<String, Any>(
            "userId" to uid,
            "branchId" to branchId,
            "actorRole" to actorRole.name,
            "action" to action.take(80),
            "entityType" to entityType.take(60),
            "entityId" to entityId.take(128),
            "summary" to summary.take(300),
            "createdAt" to FieldValue.serverTimestamp()
        )
        if (reason.isNotBlank()) {
            payload["reason"] = reason.take(300)
        }
        try {
            userDoc(uid).collection("auditLogs").document(logId).set(payload).await()
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, "users/$uid/auditLogs/$logId")
        }
    }
}
