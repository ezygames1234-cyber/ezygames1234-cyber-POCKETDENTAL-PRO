package com.example.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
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
import com.example.data.model.PracticeProfile
import com.example.data.model.StaffRole
import com.example.data.model.ToothCondition
import com.example.data.model.ToothState
import com.example.data.model.TreatmentPlan
import com.example.data.model.formatPaiseToInr
import com.example.data.repository.ClinicRepository
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

enum class MainModule(val label: String) {
    TODAY("Today"),
    SCHEDULE("Schedule"),
    PATIENTS("Patients"),
    BILLING("Billing"),
    LABS_STOCK("Labs & Stock"),
    REPORTS_SETTINGS("Reports")
}

data class ClinicWorkspaceData(
    val profile: PracticeProfile = PracticeProfile(),
    val patients: List<Patient> = emptyList(),
    val appointments: List<Appointment> = emptyList(),
    val toothStates: List<ToothState> = emptyList(),
    val treatmentPlans: List<TreatmentPlan> = emptyList(),
    val clinicalNotes: List<ClinicalNote> = emptyList(),
    val payments: List<PaymentRecord> = emptyList(),
    val labCases: List<LabCase> = emptyList(),
    val inventory: List<InventoryItem> = emptyList(),
    val patientFiles: List<PatientFile> = emptyList(),
    val auditLogs: List<AuditLog> = emptyList()
) {
    val activeRole: StaffRole get() = StaffRole.fromRaw(profile.activeRole)
    val activeBranchId: String get() = profile.activeBranchId.ifBlank { "indiranagar_main" }
}

class ClinicViewModel(
    private val repository: ClinicRepository,
    val currentUserId: String
) : ViewModel() {

    private val _selectedModule = MutableStateFlow(MainModule.TODAY)
    val selectedModule: StateFlow<MainModule> = _selectedModule.asStateFlow()

    private val _selectedPatientId = MutableStateFlow<String?>(null)
    val selectedPatientId: StateFlow<String?> = _selectedPatientId.asStateFlow()

    private val _activeVisitAppointmentId = MutableStateFlow<String?>(null)
    val activeVisitAppointmentId: StateFlow<String?> = _activeVisitAppointmentId.asStateFlow()

    private val _isSearchSheetOpen = MutableStateFlow(false)
    val isSearchSheetOpen: StateFlow<Boolean> = _isSearchSheetOpen.asStateFlow()

    private val _toastEvents = MutableSharedFlow<String>(extraBufferCapacity = 10)
    val toastEvents: SharedFlow<String> = _toastEvents.asSharedFlow()

    init {
        viewModelScope.launch {
            repository.ensureSeededPractice(currentUserId)
                .onFailure { err ->
                    _toastEvents.tryEmit(err.localizedMessage ?: "Failed to initialize clinic workspace")
                }
        }
    }

    private fun <T> Flow<T>.unwrapFirestoreErrors(label: String): Flow<T> = this.catch { error ->
        val firestoreError = generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
        if (firestoreError == null && error is CancellationException) throw error
        val rootError = firestoreError ?: error
        Log.w(TAG, "Error observing $label", rootError)
        throw rootError
    }

    private val coreStreams = combine(
        repository.observeProfile(currentUserId).unwrapFirestoreErrors("profile"),
        repository.observePatients(currentUserId).unwrapFirestoreErrors("patients"),
        repository.observeAppointments(currentUserId).unwrapFirestoreErrors("appointments"),
        repository.observeToothStates(currentUserId).unwrapFirestoreErrors("toothStates"),
        repository.observeTreatmentPlans(currentUserId).unwrapFirestoreErrors("treatmentPlans")
    ) { profile, patients, appts, teeth, plans ->
        CorePart(profile ?: PracticeProfile(userId = currentUserId), patients, appts, teeth, plans)
    }

    private val opsStreams = combine(
        repository.observeClinicalNotes(currentUserId).unwrapFirestoreErrors("clinicalNotes"),
        repository.observePayments(currentUserId).unwrapFirestoreErrors("payments"),
        repository.observeLabCases(currentUserId).unwrapFirestoreErrors("labCases"),
        repository.observeInventory(currentUserId).unwrapFirestoreErrors("inventory"),
        repository.observePatientFiles(currentUserId).unwrapFirestoreErrors("patientFiles")
    ) { notes, payments, labs, inv, files ->
        OpsPart(notes, payments, labs, inv, files)
    }

    val workspaceState: StateFlow<UiState<ClinicWorkspaceData>> = combine(
        coreStreams,
        opsStreams,
        repository.observeAuditLogs(currentUserId).unwrapFirestoreErrors("auditLogs")
    ) { core, ops, logs ->
        ClinicWorkspaceData(
            profile = core.profile,
            patients = core.patients.sortedBy { it.fullName },
            appointments = core.appointments.sortedBy { it.startsAtEpochMs },
            toothStates = core.toothStates,
            treatmentPlans = core.treatmentPlans,
            clinicalNotes = ops.notes,
            payments = ops.payments,
            labCases = ops.labCases.sortedBy { it.dueAtEpochMs },
            inventory = ops.inventory.sortedBy { it.name },
            patientFiles = ops.files,
            auditLogs = logs
        )
    }
        .map<ClinicWorkspaceData, UiState<ClinicWorkspaceData>> { UiState.Success(it) }
        .catch { error ->
            val firestoreError = generateSequence(error) { it.cause }
                .filterIsInstance<FirebaseFirestoreException>()
                .firstOrNull()
            if (firestoreError == null && error is CancellationException) throw error
            val rootError = firestoreError ?: error
            Log.w(TAG, "Workspace stream failure", rootError)
            emit(UiState.Error(rootError.localizedMessage ?: "Failed to load clinic data"))
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000L),
            initialValue = UiState.Loading
        )

    fun selectModule(module: MainModule) {
        _selectedModule.value = module
        _selectedPatientId.value = null
    }

    fun openPatientWorkspace(patientId: String) {
        _selectedPatientId.value = patientId
    }

    fun closePatientWorkspace() {
        _selectedPatientId.value = null
    }

    fun openActiveVisit(appointmentId: String) {
        _activeVisitAppointmentId.value = appointmentId
    }

    fun closeActiveVisit() {
        _activeVisitAppointmentId.value = null
    }

    fun setSearchOpen(open: Boolean) {
        _isSearchSheetOpen.value = open
    }

    fun switchBranch(branchName: String) {
        viewModelScope.launch {
            repository.switchBranchAndRole(currentUserId, branchName = branchName)
                .onSuccess { _toastEvents.tryEmit("Switched branch to $branchName") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Branch switch failed") }
        }
    }

    fun switchRole(role: StaffRole) {
        viewModelScope.launch {
            repository.switchBranchAndRole(currentUserId, role = role)
                .onSuccess { _toastEvents.tryEmit("Active view: ${role.label}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Role switch failed") }
        }
    }

    fun updatePracticeSettings(clinicName: String, upiId: String) {
        viewModelScope.launch {
            repository.switchBranchAndRole(currentUserId, clinicName = clinicName, upiId = upiId)
                .onSuccess { _toastEvents.tryEmit("Practice settings saved") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Failed to save settings") }
        }
    }

    fun registerPatient(
        branchId: String,
        fullName: String,
        primaryPhone: String,
        relationLabel: String,
        ageYears: Long,
        gender: String,
        address: String,
        medicalAlerts: List<String>,
        actorRole: StaffRole,
        onRegistered: (String) -> Unit = {}
    ) {
        viewModelScope.launch {
            repository.registerPatient(
                uid = currentUserId,
                branchId = branchId,
                fullName = fullName,
                primaryPhone = primaryPhone,
                phoneRelationLabel = relationLabel,
                ageYears = ageYears,
                gender = gender,
                address = address,
                medicalAlerts = medicalAlerts,
                actorRole = actorRole
            ).onSuccess { patId ->
                _toastEvents.tryEmit("Registered $fullName")
                onRegistered(patId)
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Registration failed")
            }
        }
    }

    fun findConflicts(
        appointments: List<Appointment>,
        branchId: String,
        doctorName: String,
        chairName: String,
        startsAtEpochMs: Long,
        durationMinutes: Long,
        ignoreAppointmentId: String? = null
    ): List<Appointment> = repository.findAppointmentConflicts(
        appointments, branchId, doctorName, chairName, startsAtEpochMs, durationMinutes, ignoreAppointmentId
    )

    fun bookAppointment(
        branchId: String,
        patient: Patient,
        doctorName: String,
        chairName: String,
        startsAtEpochMs: Long,
        durationMinutes: Long,
        chiefComplaint: String,
        conflictOverrideReason: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.createAppointment(
                uid = currentUserId,
                branchId = branchId,
                patient = patient,
                doctorName = doctorName,
                chairName = chairName,
                startsAtEpochMs = startsAtEpochMs,
                durationMinutes = durationMinutes,
                chiefComplaint = chiefComplaint,
                conflictOverrideReason = conflictOverrideReason,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Appointment booked for ${patient.fullName}")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Booking failed")
            }
        }
    }

    fun updateAppointmentStatus(appointment: Appointment, status: AppointmentStatus, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.updateAppointmentStatus(currentUserId, appointment, status, actorRole)
                .onSuccess { _toastEvents.tryEmit("${appointment.patientName}: ${status.label}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Status update failed") }
        }
    }

    fun rescheduleAppointment(
        appointment: Appointment,
        newStartEpochMs: Long,
        newDoctorName: String,
        newChairName: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.rescheduleAppointment(currentUserId, appointment, newStartEpochMs, newDoctorName, newChairName, actorRole)
                .onSuccess { _toastEvents.tryEmit("Rescheduled ${appointment.patientName}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Reschedule failed") }
        }
    }

    fun updateToothChart(
        patientId: String,
        dentitionType: DentitionType,
        fdiCode: String,
        condition: ToothCondition,
        surfaceNotes: String,
        updatedBy: String,
        branchId: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.upsertToothState(
                uid = currentUserId,
                patientId = patientId,
                dentitionType = dentitionType,
                fdiCode = fdiCode,
                condition = condition,
                surfaceNotes = surfaceNotes,
                updatedBy = updatedBy,
                branchId = branchId,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Tooth #$fdiCode marked ${condition.label}")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Chart update failed")
            }
        }
    }

    fun createTreatmentPlan(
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
    ) {
        viewModelScope.launch {
            repository.createTreatmentPlan(
                uid = currentUserId,
                branchId = branchId,
                patient = patient,
                doctorName = doctorName,
                title = title,
                fdiCode = fdiCode,
                procedureName = procedureName,
                unitFeePaise = unitFeePaise,
                gstBps = gstBps,
                sittingsPlanned = sittingsPlanned,
                consentSignedBy = consentSignedBy,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Treatment plan saved")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Failed to save plan")
            }
        }
    }

    fun advancePlanSitting(plan: TreatmentPlan, consentSignedBy: String? = null, increment: Boolean = true, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.advancePlanSittingAndConsent(currentUserId, plan, consentSignedBy, increment, actorRole)
                .onSuccess { _toastEvents.tryEmit("Updated ${plan.title}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Failed to update sitting") }
        }
    }

    fun saveClinicalNote(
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
    ) {
        viewModelScope.launch {
            repository.saveClinicalNote(
                uid = currentUserId,
                patientId = patientId,
                appointmentId = appointmentId,
                authorName = authorName,
                subjective = subjective,
                objective = objective,
                assessment = assessment,
                planText = planText,
                rxSummary = rxSummary,
                signed = signed,
                parentNoteId = parentNoteId,
                branchId = branchId,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit(if (parentNoteId != null) "Addendum added" else "Clinical note saved")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Failed to save note")
            }
        }
    }

    fun createInvoiceAndCollect(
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
    ) {
        viewModelScope.launch {
            repository.createInvoiceAndCollectPayment(
                uid = currentUserId,
                branchId = branchId,
                patient = patient,
                description = description,
                subtotalPaise = subtotalPaise,
                discountPaise = discountPaise,
                gstBps = gstBps,
                cashPaise = cashPaise,
                upiPaise = upiPaise,
                cardPaise = cardPaise,
                upiRef = upiRef,
                collectedBy = collectedBy,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Invoice & receipt recorded (${formatPaiseToInr(cashPaise + upiPaise + cardPaise)})")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Billing failed")
            }
        }
    }

    fun settleDuePayment(
        payment: PaymentRecord,
        patient: Patient?,
        cashPaise: Long,
        upiPaise: Long,
        cardPaise: Long,
        upiRef: String,
        collectedBy: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.settleDuePayment(
                uid = currentUserId,
                payment = payment,
                patient = patient,
                addCashPaise = cashPaise,
                addUpiPaise = upiPaise,
                addCardPaise = cardPaise,
                upiRef = upiRef,
                collectedBy = collectedBy,
                actorRole = actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Payment collected for ${payment.invoiceNumber}")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Collection failed")
            }
        }
    }

    fun reversePayment(payment: PaymentRecord, reason: String, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.reversePayment(currentUserId, payment, reason, actorRole)
                .onSuccess { _toastEvents.tryEmit("${payment.invoiceNumber} marked Reversed") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Reversal failed") }
        }
    }

    fun createLabCase(
        branchId: String,
        patient: Patient,
        fdiCode: String,
        vendorName: String,
        workType: String,
        shade: String,
        dueInDays: Long,
        notes: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.createLabCase(
                currentUserId, branchId, patient, fdiCode, vendorName, workType, shade, dueInDays, notes, actorRole
            ).onSuccess {
                _toastEvents.tryEmit("Lab order created ($vendorName)")
            }.onFailure {
                _toastEvents.tryEmit(it.localizedMessage ?: "Failed to create lab order")
            }
        }
    }

    fun updateLabStatus(labCase: LabCase, status: LabCaseStatus, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.updateLabStatus(currentUserId, labCase, status, actorRole)
                .onSuccess { _toastEvents.tryEmit("${labCase.patientName} lab case: ${status.label}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Lab update failed") }
        }
    }

    fun adjustInventory(item: InventoryItem, delta: Long, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.adjustInventoryQty(currentUserId, item, delta, actorRole)
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Stock adjustment failed") }
        }
    }

    fun addInventoryItem(
        branchId: String,
        name: String,
        category: String,
        unit: String,
        qty: Long,
        minThreshold: Long,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.addInventoryItem(currentUserId, branchId, name, category, unit, qty, minThreshold, actorRole)
                .onSuccess { _toastEvents.tryEmit("Added $name to inventory") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Failed to add stock item") }
        }
    }

    fun attachPatientPhoto(
        context: Context,
        patientId: String,
        uri: Uri,
        fileType: PatientFileType,
        notes: String,
        branchId: String,
        actorRole: StaffRole
    ) {
        viewModelScope.launch {
            repository.attachPatientPhotoFile(context, currentUserId, patientId, uri, fileType, notes, branchId, actorRole)
                .onSuccess { _toastEvents.tryEmit("Attached ${fileType.label}") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Failed to attach image") }
        }
    }

    fun updateMedicalAlerts(patientId: String, alerts: List<String>, branchId: String, actorRole: StaffRole) {
        viewModelScope.launch {
            repository.updatePatientMedicalAlerts(currentUserId, patientId, alerts, branchId, actorRole)
                .onSuccess { _toastEvents.tryEmit("Medical alerts updated") }
                .onFailure { _toastEvents.tryEmit(it.localizedMessage ?: "Alert update failed") }
        }
    }

    fun buildPracticeExportJson(data: ClinicWorkspaceData): String {
        return JSONObject().apply {
            put("clinicName", data.profile.clinicName)
            put("activeBranch", data.profile.activeBranchName)
            put("exportedAtEpochMs", System.currentTimeMillis())
            put("patientCount", data.patients.size)
            put("patients", JSONArray(data.patients.map { p ->
                JSONObject().apply {
                    put("clinicCode", p.clinicCode)
                    put("fullName", p.fullName)
                    put("phone", p.primaryPhone)
                    put("relation", p.phoneRelationLabel)
                    put("balanceDuePaise", p.balanceDuePaise)
                }
            }))
            put("payments", JSONArray(data.payments.map { pay ->
                JSONObject().apply {
                    put("invoiceNumber", pay.invoiceNumber)
                    put("receiptNumber", pay.receiptNumber)
                    put("patientName", pay.patientName)
                    put("totalPaise", pay.totalPaise)
                    put("paidPaise", pay.paidPaise)
                    put("status", pay.status)
                    put("reversed", pay.reversed)
                }
            }))
            put("labCases", JSONArray(data.labCases.map { l ->
                JSONObject().apply {
                    put("patientName", l.patientName)
                    put("fdiCode", l.fdiCode)
                    put("vendor", l.vendorName)
                    put("workType", l.workType)
                    put("status", l.status)
                }
            }))
        }.toString(2)
    }

    private data class CorePart(
        val profile: PracticeProfile,
        val patients: List<Patient>,
        val appointments: List<Appointment>,
        val toothStates: List<ToothState>,
        val treatmentPlans: List<TreatmentPlan>
    )

    private data class OpsPart(
        val notes: List<ClinicalNote>,
        val payments: List<PaymentRecord>,
        val labCases: List<LabCase>,
        val inventory: List<InventoryItem>,
        val files: List<PatientFile>
    )

    private companion object {
        const val TAG = "ClinicViewModel"
    }
}
