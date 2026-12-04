package com.example.data.model

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import kotlin.math.abs

enum class StaffRole(val label: String, val shortLabel: String) {
    OWNER("Owner / Admin", "Owner"),
    RECEPTION("Reception Desk", "Reception"),
    DENTIST("Dentist", "Dentist"),
    ASSISTANT("Chair Assistant", "Assistant"),
    ACCOUNTANT("Accountant", "Accounts");

    val canEditClinical: Boolean get() = this == OWNER || this == DENTIST
    val canAddDraftNotes: Boolean get() = this == OWNER || this == DENTIST || this == ASSISTANT
    val canViewClinical: Boolean get() = this != ACCOUNTANT
    val canCollectBilling: Boolean get() = this == OWNER || this == RECEPTION || this == ACCOUNTANT
    val canViewBilling: Boolean get() = this != ASSISTANT
    val canReversePayment: Boolean get() = this == OWNER || this == ACCOUNTANT
    val canManageSchedule: Boolean get() = this == OWNER || this == RECEPTION || this == DENTIST
    val canManageLabsAndStock: Boolean get() = this == OWNER || this == RECEPTION || this == ASSISTANT
    val canManageStaffAndSettings: Boolean get() = this == OWNER
    val canViewAuditAndExport: Boolean get() = this == OWNER || this == DENTIST || this == ACCOUNTANT
    val canFullExport: Boolean get() = this == OWNER || this == ACCOUNTANT

    companion object {
        fun fromRaw(raw: String): StaffRole =
            entries.firstOrNull { it.name == raw } ?: OWNER
    }
}

enum class AppointmentStatus(val label: String) {
    SCHEDULED("Scheduled"),
    ARRIVED("Arrived"),
    IN_TREATMENT("In Treatment"),
    COMPLETED("Completed"),
    NO_SHOW("No-Show"),
    CANCELLED("Cancelled");

    companion object {
        fun fromRaw(raw: String): AppointmentStatus =
            entries.firstOrNull { it.name == raw } ?: SCHEDULED
    }
}

enum class ToothCondition(val code: String, val label: String) {
    HEALTHY("HEALTHY", "Healthy"),
    CARIES("CARIES", "Caries"),
    RCT("RCT", "RCT"),
    CROWN("CROWN", "Crown"),
    FILLING("FILLING", "Filling"),
    EXTRACTED("EXTRACTED", "Extracted"),
    IMPLANT("IMPLANT", "Implant"),
    WATCH("WATCH", "Observe");

    companion object {
        fun fromRaw(raw: String): ToothCondition =
            entries.firstOrNull { it.name == raw } ?: HEALTHY
    }
}

enum class DentitionType(val label: String) {
    ADULT("Adult (FDI 11-48)"),
    PRIMARY("Primary (FDI 51-85)");

    companion object {
        fun fromRaw(raw: String): DentitionType =
            entries.firstOrNull { it.name == raw } ?: ADULT
    }
}

enum class PlanStatus(val label: String) {
    PROPOSED("Estimate"),
    ACTIVE("Active"),
    COMPLETED("Completed");

    companion object {
        fun fromRaw(raw: String): PlanStatus =
            entries.firstOrNull { it.name == raw } ?: PROPOSED
    }
}

enum class PaymentStatus(val label: String) {
    DUE("Due"),
    PARTIAL("Partial"),
    PAID("Paid"),
    REVERSED("Reversed");

    companion object {
        fun fromRaw(raw: String): PaymentStatus =
            entries.firstOrNull { it.name == raw } ?: DUE
    }
}

enum class LabCaseStatus(val label: String) {
    SENT("Sent to Lab"),
    RECEIVED("Received"),
    FITTED("Fitted");

    companion object {
        fun fromRaw(raw: String): LabCaseStatus =
            entries.firstOrNull { it.name == raw } ?: SENT
    }
}

enum class PatientFileType(val label: String) {
    INTRAORAL("Intraoral Photo"),
    OPG_XRAY("OPG X-Ray"),
    RVG("RVG IOPA"),
    CONSENT("Signed Consent");

    companion object {
        fun fromRaw(raw: String): PatientFileType =
            entries.firstOrNull { it.name == raw } ?: INTRAORAL
    }
}

@Keep
@IgnoreExtraProperties
data class PracticeProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val clinicName: String = "Smiles & Roots Dental Studio",
    val activeBranchId: String = "indiranagar",
    val activeBranchName: String = "Indiranagar Main",
    val branches: List<String> = listOf("Indiranagar Main", "Koramangala Studio"),
    val activeRole: String = StaffRole.OWNER.name,
    val upiId: String = "smilesdental@icici",
    val gstin: String = "29AABCS1429B1Z5",
    val seeded: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class Patient(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val clinicCode: String = "",
    val fullName: String = "",
    val primaryPhone: String = "",
    val phoneRelationLabel: String = "Self",
    val ageYears: Long = 30L,
    val gender: String = "Female",
    val address: String = "",
    val emergencyContact: String = "",
    val medicalAlerts: List<String> = emptyList(),
    val whatsappOptOut: Boolean = false,
    val balanceDuePaise: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class Appointment(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val patientId: String = "",
    val patientName: String = "",
    val patientPhone: String = "",
    val doctorName: String = "Dr. Ananya Deshmukh",
    val chairName: String = "Chair 1",
    val startsAtEpochMs: Long = 0L,
    val durationMinutes: Long = 30L,
    val status: String = AppointmentStatus.SCHEDULED.name,
    val arrivedAtEpochMs: Long = 0L,
    val chiefComplaint: String = "",
    val conflictOverrideReason: String = "",
    val notes: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class ToothState(
    @DocumentId val id: String = "",
    val userId: String = "",
    val patientId: String = "",
    val dentitionType: String = DentitionType.ADULT.name,
    val fdiCode: String = "",
    val conditionCode: String = ToothCondition.HEALTHY.name,
    val surfaceNotes: String = "",
    val updatedBy: String = "Dr. Ananya Deshmukh",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class TreatmentPlan(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val patientId: String = "",
    val patientName: String = "",
    val doctorName: String = "Dr. Ananya Deshmukh",
    val title: String = "",
    val fdiCode: String = "",
    val procedureName: String = "",
    val unitFeePaise: Long = 0L,
    val gstBps: Long = 0L,
    val sittingsPlanned: Long = 1L,
    val sittingsCompleted: Long = 0L,
    val status: String = PlanStatus.PROPOSED.name,
    val consentSignedBy: String = "",
    val consentSignedAtEpochMs: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val gstPaise: Long get() = (unitFeePaise * gstBps) / 10000L
    val totalWithGstPaise: Long get() = unitFeePaise + gstPaise
}

@Keep
@IgnoreExtraProperties
data class ClinicalNote(
    @DocumentId val id: String = "",
    val userId: String = "",
    val patientId: String = "",
    val appointmentId: String = "",
    val authorName: String = "Dr. Ananya Deshmukh",
    val subjective: String = "",
    val objective: String = "",
    val assessment: String = "",
    val planText: String = "",
    val rxSummary: String = "",
    val signed: Boolean = false,
    val parentNoteId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class PaymentRecord(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val patientId: String = "",
    val patientName: String = "",
    val invoiceNumber: String = "",
    val receiptNumber: String = "",
    val description: String = "",
    val subtotalPaise: Long = 0L,
    val discountPaise: Long = 0L,
    val gstPaise: Long = 0L,
    val totalPaise: Long = 0L,
    val cashPaise: Long = 0L,
    val upiPaise: Long = 0L,
    val cardPaise: Long = 0L,
    val upiRef: String = "",
    val status: String = PaymentStatus.DUE.name,
    val dueDateEpochMs: Long = 0L,
    val collectedBy: String = "Reception",
    val reversed: Boolean = false,
    val reversesPaymentId: String = "",
    val reversalReason: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val paidPaise: Long get() = if (reversed) 0L else cashPaise + upiPaise + cardPaise
    val remainingPaise: Long get() = if (reversed) 0L else (totalPaise - paidPaise).coerceAtLeast(0L)
}

@Keep
@IgnoreExtraProperties
data class LabCase(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val patientId: String = "",
    val patientName: String = "",
    val fdiCode: String = "",
    val vendorName: String = "",
    val workType: String = "",
    val shade: String = "A2",
    val sentAtEpochMs: Long = 0L,
    val dueAtEpochMs: Long = 0L,
    val status: String = LabCaseStatus.SENT.name,
    val notes: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class InventoryItem(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val name: String = "",
    val category: String = "Consumables",
    val unit: String = "Boxes",
    val currentQty: Long = 0L,
    val minThresholdQty: Long = 5L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val isLowStock: Boolean get() = currentQty <= minThresholdQty
}

@Keep
@IgnoreExtraProperties
data class PatientFile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val patientId: String = "",
    val fileName: String = "",
    val fileType: String = PatientFileType.INTRAORAL.name,
    val localUri: String = "",
    val sizeBytes: Long = 0L,
    val notes: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class AuditLog(
    @DocumentId val id: String = "",
    val userId: String = "",
    val branchId: String = "indiranagar",
    val actorRole: String = StaffRole.OWNER.name,
    val action: String = "",
    val entityType: String = "",
    val entityId: String = "",
    val summary: String = "",
    val reason: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null
)

object FdiConstants {
    val adultUpperRight = listOf("18", "17", "16", "15", "14", "13", "12", "11")
    val adultUpperLeft = listOf("21", "22", "23", "24", "25", "26", "27", "28")
    val adultLowerRight = listOf("48", "47", "46", "45", "44", "43", "42", "41")
    val adultLowerLeft = listOf("31", "32", "33", "34", "35", "36", "37", "38")

    val primaryUpperRight = listOf("55", "54", "53", "52", "51")
    val primaryUpperLeft = listOf("61", "62", "63", "64", "65")
    val primaryLowerRight = listOf("85", "84", "83", "82", "81")
    val primaryLowerLeft = listOf("71", "72", "73", "74", "75")

    val indianRxTemplates = listOf(
        "Tab. Augmentin 625mg (1-0-1 after food × 5 days)",
        "Tab. Zerodol-SP (1-0-1 after food × 3 days)",
        "Tab. Ketorol-DT 10mg (SOS for severe pain)",
        "Tab. Pan-40 (1-0-0 empty stomach × 5 days)",
        "Cap. Paracetamol 650mg (1-0-1 × 3 days)",
        "Hexidine Mouthwash 0.2% (10ml rinse BD × 7 days)"
    )

    val commonProcedures = listOf(
        "Consultation & Oral Exam" to 30000L,
        "Scaling & Polishing (Ultrasonic)" to 120000L,
        "Composite Restoration (Class I/II)" to 150000L,
        "Root Canal Treatment (RCT - Molar)" to 450000L,
        "Zirconia Crown (Monolithic)" to 850000L,
        "PFM Crown" to 450000L,
        "Simple Extraction" to 100000L,
        "Surgical Impaction Removal" to 450000L,
        "Titanium Dental Implant" to 2800000L
    )

    val clinicDoctors = listOf(
        "Dr. Ananya Deshmukh (MDS Endo)",
        "Dr. Vikram Mehta (MDS Prostho)",
        "Dr. Kavya Nair (BDS General)"
    )

    val clinicChairs = listOf("Chair 1", "Chair 2", "Chair 3 (Surgical)")
}

fun branchIdForName(branchName: String): String =
    branchName.lowercase().replace(Regex("[^a-z0-9]+"), "_").trim('_').ifEmpty { "main" }

/**
 * Formats integer paise into Indian Rupee format (e.g., 125050L -> "₹1,250.50", 6000000L -> "₹60,000").
 */
fun formatPaiseToInr(paise: Long, showZeroPaise: Boolean = false): String {
    val sign = if (paise < 0) "-" else ""
    val absVal = abs(paise)
    val rupees = absVal / 100L
    val remPaise = absVal % 100L
    val rupeesStr = formatIndianInteger(rupees)
    return if (remPaise == 0L && !showZeroPaise) {
        "${sign}₹$rupeesStr"
    } else {
        "${sign}₹$rupeesStr.${remPaise.toString().padStart(2, '0')}"
    }
}

private fun formatIndianInteger(value: Long): String {
    val s = value.toString()
    if (s.length <= 3) return s
    val lastThree = s.takeLast(3)
    val rest = s.dropLast(3)
    val groupedRest = rest.reversed().chunked(2).joinToString(",").reversed()
    return "$groupedRest,$lastThree"
}

fun parseRupeesToPaise(input: String): Long {
    val cleaned = input.trim().replace(",", "").replace("₹", "")
    if (cleaned.isEmpty()) return 0L
    val dbl = cleaned.toDoubleOrNull() ?: return 0L
    return (dbl * 100.0).toLong().coerceAtLeast(0L)
}
