package com.example.ui.viewmodel

/**
 * Stable product-level navigation identifiers shared by Android navigation,
 * deep-link routing and future platform parity work.
 *
 * This registry describes destinations; it does not imply that every destination
 * already has a complete screen or backend workflow.
 */
enum class ClinicDestination(
    val id: String,
    val label: String
) {
    OVERVIEW("overview", "Overview"),
    APPOINTMENTS("appointments", "Appointments"),
    PATIENTS("patients", "Patients"),
    DENTAL_CHART("dental-chart", "Dental chart"),
    TREATMENT_PLANS("treatment-plans", "Treatment plans"),
    CLINICAL_RECORDS("clinical-records", "Clinical records"),
    BILLING("billing", "Billing"),
    LABORATORY("laboratory", "Laboratory"),
    INVENTORY("inventory", "Inventory"),
    REPORTS("reports", "Reports"),
    TEAM("team", "Team"),
    SETTINGS("settings", "Settings");

    companion object {
        /** Canonical product order. Do not derive this from enum display labels. */
        val ordered: List<ClinicDestination> = entries.toList()

        /** Unknown or retired IDs safely resolve to Overview. */
        fun fromId(id: String?): ClinicDestination =
            entries.firstOrNull { it.id == id } ?: OVERVIEW
    }
}
