package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.ui.viewmodel.MainModule

data class HelpGuideStep(val title: String, val detail: String, val targetHint: String)

data class HelpGuideContent(val title: String, val intro: String, val steps: List<HelpGuideStep>)

fun helpGuideFor(module: MainModule, inPatientWorkspace: Boolean): HelpGuideContent {
    if (inPatientWorkspace) return HelpGuideContent(
        "Patient workspace · Clinical chart · RVG",
        "Confirm the patient identity before opening or changing any clinical information.",
        listOf(
            HelpGuideStep("Confirm patient", "Check the patient name and clinic code shown in the workspace header.", "Patient header"),
            HelpGuideStep("Choose the correct tab", "Open Overview, Clinical notes, Dental chart, Files/RVG, Plans or Billing as needed.", "Workspace tabs"),
            HelpGuideStep("Create a dated examination", "Use the actual examination date. A copied chart is only a starting point; verify every carried-forward finding.", "Dental chart"),
            HelpGuideStep("Record FDI findings", "Select the correct FDI tooth and surface. Record only findings the clinician has actually assessed.", "Tooth chart"),
            HelpGuideStep("Attach radiographs", "Upload to this patient's record and link the relevant examination/tooth when offered. Compare only matching patient, tooth/region and image dates.", "Files / RVG"),
            HelpGuideStep("Sign only after review", "The clinician should review the examination before using sign/lock. New clinical notes are unsigned by default.", "Sign / lock")
        )
    )
    return when (module) {
        MainModule.TODAY -> HelpGuideContent("Today · Clinic overview", "Use this screen to coordinate today's clinic activity.", listOf(
            HelpGuideStep("Review today's schedule", "Check appointments and the current visit status.", "Chronological schedule"),
            HelpGuideStep("Mark arrivals accurately", "Mark Arrived only when the patient has checked in; start treatment when the visit actually begins.", "Appointment actions"),
            HelpGuideStep("Open the patient record", "Continue from the existing patient file rather than creating another record.", "Patient name"),
            HelpGuideStep("Check due work", "Review overdue lab work and due balances, then open the related record.", "Due / overdue cards")
        ))
        MainModule.SCHEDULE -> HelpGuideContent("Appointments & reception", "Book visits against the correct patient, branch and dentist.", listOf(
            HelpGuideStep("Find the patient", "Search and select the existing patient. Register only if no matching record exists.", "Patient selector"),
            HelpGuideStep("Assign branch and dentist", "Choose the location and treating dentist for this visit.", "Branch / dentist"),
            HelpGuideStep("Set date and time", "Enter the confirmed appointment date, time and realistic duration in local clinic time.", "Date / time"),
            HelpGuideStep("Add visit reason", "Use a short description; keep detailed clinical findings in the clinical record.", "Visit reason"),
            HelpGuideStep("Update status", "Use Scheduled, Arrived, In treatment, Completed, No show or Cancelled only when accurate.", "Status")
        ))
        MainModule.PATIENTS -> HelpGuideContent("Patient registration", "Create one reliable patient identity and reuse it for every visit.", listOf(
            HelpGuideStep("Search first", "Search by name, mobile or clinic code before registering. Open and verify likely matches.", "Patient search"),
            HelpGuideStep("Register once", "Enter the confirmed full name, correct 10-digit mobile and the patient's stated gender.", "New patient form"),
            HelpGuideStep("Add optional details", "Enter date of birth, branch, phone relationship, address and medical alerts only when known and verified.", "Optional fields"),
            HelpGuideStep("Review and save", "Check spelling, digits and who owns the phone. Use the patient code for internal reference.", "Register")
        ))
        MainModule.BILLING -> HelpGuideContent("Billing & payments", "An invoice and a payment receipt are separate events.", listOf(
            HelpGuideStep("Select patient", "Confirm the patient and review any chart-linked prefilled details.", "Patient"),
            HelpGuideStep("Describe the service", "Use the specific approved procedure/service and agreed amount.", "Description / amount"),
            HelpGuideStep("Review tax and total", "Check subtotal and applicable GST before issuing.", "GST / total"),
            HelpGuideStep("Record money received", "Enter only the amount actually received now, with payment method and reference if available.", "Receive payment"),
            HelpGuideStep("Reconcile balance", "Match receipts against actual cash, UPI or bank settlement. Never enter one receipt twice.", "Outstanding balance")
        ))
        MainModule.LABS_STOCK -> HelpGuideContent("Laboratory & inventory", "Keep lab handoffs and stock movements traceable.", listOf(
            HelpGuideStep("Create a lab order", "Select the correct patient and external laboratory/vendor.", "Patient / lab"),
            HelpGuideStep("Specify work", "Choose all required work types and enter the correct FDI tooth, shade and dentist-confirmed instructions.", "Work type / tooth / shade"),
            HelpGuideStep("Track handoff", "Update Sent, Received and Fitted only when each event actually occurs.", "Lab status"),
            HelpGuideStep("Record stock movements", "Purchases increase stock; usage and stock-out adjustments reduce it. Use the same unit consistently.", "Inventory movement"),
            HelpGuideStep("Investigate differences", "Do not use an adjustment to hide a shortage. Record a clear reason for corrections.", "Stock balance")
        ))
        MainModule.REPORTS_SETTINGS -> HelpGuideContent("Reports, team & clinic settings", "Reports summarise saved activity; owners and administrators maintain clinic setup and access.", listOf(
            HelpGuideStep("Review reports", "Use the available 7-day, 30-day and 90-day views, then check the underlying source records.", "Report period"),
            HelpGuideStep("Daily close", "Review appointment outcomes, unsigned clinical work, plan progress, lab handoffs, stock and actual receipts.", "Daily review"),
            HelpGuideStep("Clinic and branch settings", "Use the official clinic name and distinct branch names. Avoid duplicate locations.", "Clinic settings"),
            HelpGuideStep("Invite team members", "Invite each staff member using their own email and the correct role. Never share logins.", "Team access"),
            HelpGuideStep("Protect patient information", "Use only records needed for your role. Do not send passwords, API keys or patient exports in WhatsApp groups.", "Access controls")
        ))
    }
}

@Composable
fun ClinicHelpDialog(
    content: HelpGuideContent,
    stepIndex: Int,
    welcome: Boolean,
    onStepChange: (Int) -> Unit,
    onDismiss: () -> Unit,
    onStart: () -> Unit,
    onOpenHandbook: () -> Unit
) {
    val step = content.steps.getOrNull(stepIndex)
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Filled.MenuBook, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
        title = { Text(if (welcome) "Welcome to POCKETDENTAL PRO" else content.title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(if (welcome) "Your in-app help is available on every screen. Tap Help whenever you are unsure; it will explain the current module one step at a time." else content.intro, style = MaterialTheme.typography.bodyMedium)
                if (!welcome && step != null) {
                    Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("STEP ${stepIndex + 1} OF ${content.steps.size}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                            Text("➜ ${step.targetHint}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                            Text(step.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(step.detail, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                if (!welcome) Text("Look for the control named by the arrow above. This Android guide currently provides a directional label, not an on-screen spotlight. Screen layouts can vary with your role.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        },
        confirmButton = {
            if (welcome) Button(onClick = onStart) { Text("Start guided help") }
            else Button(onClick = { if (stepIndex < content.steps.lastIndex) onStepChange(stepIndex + 1) else onDismiss() }) {
                Text(if (stepIndex == content.steps.lastIndex) "Finish" else "Next")
                Icon(Icons.Filled.ArrowForward, null, modifier = Modifier.padding(start = 6.dp))
            }
        },
        dismissButton = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (!welcome && stepIndex > 0) OutlinedButton(onClick = { onStepChange(stepIndex - 1) }) {
                    Icon(Icons.Filled.ArrowBack, null); Text("Back")
                }
                OutlinedButton(onClick = onOpenHandbook) { Text("Open full handbook") }
            }
        }
    )
}
