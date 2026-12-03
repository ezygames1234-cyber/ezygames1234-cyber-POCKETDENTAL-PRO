package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AddPhotoAlternate
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.data.model.Appointment
import com.example.data.model.AppointmentStatus
import com.example.data.model.ClinicalNote
import com.example.data.model.DentitionType
import com.example.data.model.LabCaseStatus
import com.example.data.model.Patient
import com.example.data.model.PatientFileType
import com.example.data.model.PlanStatus
import com.example.data.model.ToothCondition
import com.example.data.model.ToothState
import com.example.data.model.TreatmentPlan
import com.example.data.model.formatPaiseToInr
import com.example.ui.components.AppointmentStatusBadge
import com.example.ui.components.MedicalAlertBanner
import com.example.ui.components.StatusPill
import com.example.ui.components.formatShortDate
import com.example.ui.components.formatTimeOnly
import com.example.ui.components.openWhatsAppReminder
import com.example.ui.theme.InfoBlue
import com.example.ui.theme.InfoBlueContainer
import com.example.ui.theme.MonoAmountStyle
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.theme.SuccessGreen
import com.example.ui.theme.SuccessGreenContainer
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningAmberContainer
import com.example.ui.viewmodel.ClinicWorkspaceData

@Composable
fun PatientWorkspaceScreen(
    patient: Patient,
    workspace: ClinicWorkspaceData,
    initialTab: Int = 0,
    onBack: () -> Unit,
    onSwitchPatient: (String) -> Unit,
    onChartTooth: (DentitionType, String, ToothCondition, String) -> Unit,
    onCreatePlan: (String, String, String, Long, Long, String) -> Unit,
    onAdvancePlan: (TreatmentPlan) -> Unit,
    onSaveSoapNote: (String?, String, String, String, String, String, Boolean, String?) -> Unit,
    onAttachFile: (Uri, PatientFileType) -> Unit,
    onCreateInvoice: (String, Long, Long, Long, Long, Long, String) -> Unit,
    onOpenBillingTab: () -> Unit,
    onCreateLabCase: (String, String, String, String, Long) -> Unit,
    onUpdateLabStatus: (com.example.data.model.LabCase, LabCaseStatus) -> Unit
) {
    BackHandler { onBack() }

    val context = LocalContext.current
    val role = workspace.activeRole
    var selectedTab by remember(patient.id, initialTab) { mutableIntStateOf(initialTab) }

    val familyMembers = remember(workspace.patients, patient.primaryPhone) {
        workspace.patients.filter { it.primaryPhone == patient.primaryPhone }
    }
    val patientAppts = remember(workspace.appointments, patient.id) {
        workspace.appointments.filter { it.patientId == patient.id }.sortedByDescending { it.startsAtEpochMs }
    }
    val patientTeeth = remember(workspace.toothStates, patient.id) {
        workspace.toothStates.filter { it.patientId == patient.id }
    }
    val patientPlans = remember(workspace.treatmentPlans, patient.id) {
        workspace.treatmentPlans.filter { it.patientId == patient.id }
    }
    val patientNotes = remember(workspace.clinicalNotes, patient.id) {
        workspace.clinicalNotes.filter { it.patientId == patient.id }
    }
    val patientFiles = remember(workspace.patientFiles, patient.id) {
        workspace.patientFiles.filter { it.patientId == patient.id }
    }
    val patientPayments = remember(workspace.payments, patient.id) {
        workspace.payments.filter { it.patientId == patient.id }
    }
    val patientLabs = remember(workspace.labCases, patient.id) {
        workspace.labCases.filter { it.patientId == patient.id }
    }

    var toothEditTarget by remember { mutableStateOf<Triple<String, DentitionType, ToothState?>?>(null) }
    var showNewPlanSheet by remember { mutableStateOf(false) }
    var soapDialogTarget by remember { mutableStateOf<String?>(null) } // null=closed, ""=new, noteId=addendum
    var showNewInvoiceSheet by remember { mutableStateOf(false) }
    var showNewLabSheet by remember { mutableStateOf(false) }
    var selectedFileType by remember { mutableStateOf(PatientFileType.INTRAORAL) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            onAttachFile(uri, selectedFileType)
        }
    }

    val tabs = listOf(
        "Overview",
        "Timeline",
        "Chart & Plans",
        "Clinical Notes & Rx",
        "Files & X-Rays",
        "Billing",
        "Labs"
    )

    Column(modifier = Modifier.fillMaxSize()) {
        // Sticky Patient Header
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 1.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        IconButton(
                            onClick = onBack,
                            modifier = Modifier.testTag("patient_workspace_back")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                        Column {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(patient.fullName, style = MaterialTheme.typography.titleLarge)
                                Text(patient.clinicCode, style = MonoSmallStyle, color = MaterialTheme.colorScheme.primary)
                            }
                            Text(
                                text = "${patient.ageYears}y ${patient.gender} · +91 ${patient.primaryPhone} (${patient.phoneRelationLabel})",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    if (patient.balanceDuePaise > 0L && role.canViewBilling) {
                        StatusPill(
                            text = "Due ${formatPaiseToInr(patient.balanceDuePaise)}",
                            bg = WarningAmberContainer,
                            fg = WarningAmber
                        )
                    }
                }

                if (familyMembers.size > 1) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Family:", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        familyMembers.forEach { member ->
                            FilterChip(
                                selected = member.id == patient.id,
                                onClick = { onSwitchPatient(member.id) },
                                label = { Text("${member.fullName} (${member.phoneRelationLabel})") }
                            )
                        }
                    }
                }

                MedicalAlertBanner(patient.medicalAlerts)
            }
        }

        // Tab Navigation
        ScrollableTabRow(
            selectedTabIndex = selectedTab,
            edgePadding = 12.dp,
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            tabs.forEachIndexed { idx, label ->
                Tab(
                    selected = selectedTab == idx,
                    onClick = { selectedTab = idx },
                    text = { Text(label) }
                )
            }
        }

        // Tab Body
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (selectedTab) {
                0 -> { // OVERVIEW
                    item {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text("Patient Summary", style = MaterialTheme.typography.titleMedium)
                                Text("Address: ${patient.address.ifBlank { "Bengaluru" }}", style = MaterialTheme.typography.bodyMedium)
                                Text(
                                    "Emergency Contact: ${patient.emergencyContact.ifBlank { "+91 ${patient.primaryPhone}" }}",
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            openWhatsAppReminder(
                                                context,
                                                patient.primaryPhone,
                                                "Namaste ${patient.fullName}, summary from ${workspace.profile.clinicName}. Active balance: ${formatPaiseToInr(patient.balanceDuePaise)}. Please call for any post-op queries."
                                            )
                                        },
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Send wa.me Summary")
                                    }
                                    if (role.canCollectBilling) {
                                        FilledTonalButton(
                                            onClick = { selectedTab = 5 },
                                            shape = RoundedCornerShape(10.dp)
                                        ) {
                                            Text("View Billing")
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item {
                        Text("Active Treatment Plans (${patientPlans.size})", style = MaterialTheme.typography.titleMedium)
                    }
                    items(patientPlans, key = { it.id }) { plan ->
                        TreatmentPlanCard(plan = plan, canEdit = role.canEditClinical, onAdvance = { onAdvancePlan(plan) })
                    }
                }

                1 -> { // TIMELINE
                    item { Text("Unified Care Timeline", style = MaterialTheme.typography.titleMedium) }
                    items(patientAppts, key = { "tl_a_${it.id}" }) { appt ->
                        Card(
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${formatShortDate(appt.startsAtEpochMs)} · ${formatTimeOnly(appt.startsAtEpochMs)}", style = MonoSmallStyle)
                                    AppointmentStatusBadge(appt.status)
                                }
                                Text(appt.chiefComplaint, style = MaterialTheme.typography.titleSmall)
                                Text(appt.doctorName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    if (role.canViewClinical) {
                        items(patientNotes, key = { "tl_n_${it.id}" }) { note ->
                            ClinicalNoteCard(note = note, canAddAddendum = role.canAddDraftNotes) {
                                soapDialogTarget = note.id
                            }
                        }
                    }
                }

                2 -> { // CHART & PLANS
                    if (!role.canViewClinical) {
                        item {
                            Text(
                                "Accountant role does not have clinical chart access.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    } else {
                        item {
                            FdiToothChartSection(
                                toothStates = patientTeeth,
                                canEdit = role.canEditClinical,
                                onSelectToothForEdit = { code, dentition, state ->
                                    toothEditTarget = Triple(code, dentition, state)
                                }
                            )
                        }
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Treatment Plans & Estimates", style = MaterialTheme.typography.titleMedium)
                                if (role.canEditClinical) {
                                    FilledTonalButton(onClick = { showNewPlanSheet = true }) {
                                        Icon(Icons.Filled.Add, null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("New Plan")
                                    }
                                }
                            }
                        }
                        items(patientPlans, key = { it.id }) { plan ->
                            TreatmentPlanCard(plan = plan, canEdit = role.canEditClinical, onAdvance = { onAdvancePlan(plan) })
                        }
                    }
                }

                3 -> { // CLINICAL NOTES & Rx
                    if (!role.canViewClinical) {
                        item { Text("Clinical notes are restricted for Accountant role.") }
                    } else {
                        if (role.canAddDraftNotes) {
                            item {
                                Button(
                                    onClick = { soapDialogTarget = "" },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Icon(Icons.Filled.Add, null)
                                    Spacer(Modifier.width(6.dp))
                                    Text("Write SOAP Note & Prescription")
                                }
                            }
                        }
                        items(patientNotes, key = { it.id }) { note ->
                            ClinicalNoteCard(note = note, canAddAddendum = role.canAddDraftNotes) {
                                soapDialogTarget = note.id
                            }
                        }
                    }
                }

                4 -> { // FILES & X-RAYS
                    item {
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Attach Intraoral Photo or X-Ray", style = MaterialTheme.typography.titleMedium)
                                Row(
                                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    PatientFileType.entries.forEach { ft ->
                                        FilterChip(
                                            selected = selectedFileType == ft,
                                            onClick = { selectedFileType = ft },
                                            label = { Text(ft.label) }
                                        )
                                    }
                                }
                                Button(
                                    onClick = {
                                        photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Filled.AddPhotoAlternate, null)
                                    Spacer(Modifier.width(6.dp))
                                    Text("Pick Image (Zero-Permission Photo Picker)")
                                }
                            }
                        }
                    }
                    items(patientFiles, key = { it.id }) { file ->
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("${PatientFileType.fromRaw(file.fileType).label} · ${file.fileName}", style = MaterialTheme.typography.titleSmall)
                                AsyncImage(
                                    model = Uri.parse(file.localUri),
                                    contentDescription = file.fileName,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(180.dp)
                                        .clip(RoundedCornerShape(10.dp)),
                                    contentScale = ContentScale.Crop
                                )
                            }
                        }
                    }
                }

                5 -> { // BILLING & RECEIPTS
                    if (!role.canViewBilling) {
                        item { Text("Billing & ledger are hidden for Assistant role.") }
                    } else {
                        if (role.canCollectBilling) {
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = { showNewInvoiceSheet = true },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Icon(Icons.Filled.Payments, null)
                                        Spacer(Modifier.width(6.dp))
                                        Text("New Invoice / Collect")
                                    }
                                    OutlinedButton(
                                        onClick = onOpenBillingTab,
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text("Full Register")
                                    }
                                }
                            }
                        }
                        items(patientPayments, key = { it.id }) { pay ->
                            Card(
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                            ) {
                                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(pay.invoiceNumber, style = MonoSmallStyle, color = MaterialTheme.colorScheme.primary)
                                        Text(formatPaiseToInr(pay.totalPaise), style = MonoAmountStyle)
                                    }
                                    Text(pay.description, style = MaterialTheme.typography.bodyMedium)
                                    Text(
                                        "Paid: ${formatPaiseToInr(pay.paidPaise)} (Cash ${formatPaiseToInr(pay.cashPaise)} · UPI ${formatPaiseToInr(pay.upiPaise)}) · ${pay.status}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }

                6 -> { // LABS
                    if (role.canManageLabsAndStock || role.canEditClinical) {
                        item {
                            Button(
                                onClick = { showNewLabSheet = true },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Filled.Science, null)
                                Spacer(Modifier.width(6.dp))
                                Text("Create Lab Order")
                            }
                        }
                    }
                    items(patientLabs, key = { it.id }) { lab ->
                        LabCaseCard(
                            labCase = lab,
                            canUpdate = role.canManageLabsAndStock,
                            onAdvanceStatus = { next -> onUpdateLabStatus(lab, next) },
                            onSendWhatsApp = {
                                openWhatsAppReminder(
                                    context,
                                    patient.primaryPhone,
                                    "Namaste ${patient.fullName}, your dental crown/prosthesis (#${lab.fdiCode}) has arrived at ${workspace.profile.clinicName}. Let's schedule your fitting!"
                                )
                            }
                        )
                    }
                }
            }
        }
    }

    toothEditTarget?.let { (code, dentition, existing) ->
        ToothEditSheet(
            fdiCode = code,
            existingState = existing,
            onDismiss = { toothEditTarget = null },
            onSave = { cond, notes ->
                onChartTooth(dentition, code, cond, notes)
                toothEditTarget = null
            }
        )
    }

    if (showNewPlanSheet) {
        NewTreatmentPlanSheet(
            patient = patient,
            onDismiss = { showNewPlanSheet = false },
            onSave = { title, fdi, proc, feePaise, sittings, signedBy ->
                onCreatePlan(title, fdi, proc, feePaise, sittings, signedBy)
                showNewPlanSheet = false
            }
        )
    }

    soapDialogTarget?.let { target ->
        SoapAndRxSheet(
            title = if (target.isEmpty()) "New SOAP Note & Rx" else "Add Append-Only Addendum",
            parentNoteId = target.ifEmpty { null },
            onDismiss = { soapDialogTarget = null },
            onSave = { s, o, a, p, rx, signed ->
                onSaveSoapNote(null, s, o, a, p, rx, signed, target.ifEmpty { null })
                soapDialogTarget = null
            }
        )
    }

    if (showNewInvoiceSheet) {
        CreateInvoiceSheet(
            patient = patient,
            upiId = workspace.profile.upiId,
            onDismiss = { showNewInvoiceSheet = false },
            onConfirm = { desc, sub, disc, cash, upi, card, ref ->
                onCreateInvoice(desc, sub, disc, cash, upi, card, ref)
                showNewInvoiceSheet = false
            }
        )
    }

    if (showNewLabSheet) {
        CreateLabCaseSheet(
            patient = patient,
            onDismiss = { showNewLabSheet = false },
            onConfirm = { fdi, vendor, work, shade, days ->
                onCreateLabCase(fdi, vendor, work, shade, days)
                showNewLabSheet = false
            }
        )
    }
}

@Composable
private fun TreatmentPlanCard(
    plan: TreatmentPlan,
    canEdit: Boolean,
    onAdvance: () -> Unit
) {
    val progress = (plan.sittingsCompleted.toFloat() / plan.sittingsPlanned.coerceAtLeast(1L).toFloat()).coerceIn(0f, 1f)
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(plan.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                Text(formatPaiseToInr(plan.totalWithGstPaise), style = MonoAmountStyle, color = MaterialTheme.colorScheme.primary)
            }
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "Sittings: ${plan.sittingsCompleted}/${plan.sittingsPlanned} · ${PlanStatus.fromRaw(plan.status).label}" +
                        if (plan.consentSignedBy.isNotBlank()) " · Consent Signed" else "",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (canEdit && plan.sittingsCompleted < plan.sittingsPlanned) {
                    FilledTonalButton(onClick = onAdvance, shape = RoundedCornerShape(8.dp)) {
                        Icon(Icons.Filled.Check, null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Complete Sitting")
                    }
                }
            }
        }
    }
}

@Composable
private fun ClinicalNoteCard(
    note: ClinicalNote,
    canAddAddendum: Boolean,
    onAddAddendum: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = if (note.parentNoteId.isNotBlank()) "Addendum · ${note.authorName}" else note.authorName,
                    style = MaterialTheme.typography.titleSmall
                )
                StatusPill(
                    text = if (note.signed) "Signed & Locked" else "Draft",
                    bg = if (note.signed) SuccessGreenContainer else WarningAmberContainer,
                    fg = if (note.signed) SuccessGreen else WarningAmber
                )
            }
            if (note.subjective.isNotBlank()) Text("S: ${note.subjective}", style = MaterialTheme.typography.bodySmall)
            if (note.objective.isNotBlank()) Text("O: ${note.objective}", style = MaterialTheme.typography.bodySmall)
            if (note.assessment.isNotBlank()) Text("A: ${note.assessment}", style = MaterialTheme.typography.bodySmall)
            if (note.planText.isNotBlank()) Text("P: ${note.planText}", style = MaterialTheme.typography.bodyMedium)
            if (note.rxSummary.isNotBlank()) {
                Surface(shape = RoundedCornerShape(8.dp), color = InfoBlueContainer.copy(alpha = 0.6f)) {
                    Text(
                        text = "Rx:\n${note.rxSummary}",
                        style = MaterialTheme.typography.bodySmall,
                        color = InfoBlue,
                        modifier = Modifier.padding(8.dp)
                    )
                }
            }
            if (note.signed && canAddAddendum) {
                OutlinedButton(onClick = onAddAddendum, shape = RoundedCornerShape(8.dp)) {
                    Icon(Icons.Filled.Lock, null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Append Addendum")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ActiveVisitModal(
    appointment: Appointment,
    patient: Patient?,
    onDismiss: () -> Unit,
    onOpenFullChart: () -> Unit,
    onCompleteVisitAndNote: (String, String, String, String, String) -> Unit,
    onGoToBilling: () -> Unit
) {
    var subjective by remember { mutableStateOf(appointment.chiefComplaint) }
    var objective by remember { mutableStateOf("") }
    var assessment by remember { mutableStateOf("") }
    var planText by remember { mutableStateOf("") }
    var rxSummary by remember { mutableStateOf("") }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("Active Chairside Visit", style = MaterialTheme.typography.titleLarge)
                    Text("${appointment.patientName} · ${appointment.chairName}", style = MaterialTheme.typography.bodySmall)
                }
                FilledTonalButton(onClick = onOpenFullChart) {
                    Text("Open FDI Chart")
                }
            }
            if (patient != null) {
                MedicalAlertBanner(patient.medicalAlerts)
            }
            OutlinedTextField(value = subjective, onValueChange = { subjective = it }, label = { Text("Chief Complaint (S)") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = objective, onValueChange = { objective = it }, label = { Text("Findings / Tooth # (O)") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = planText, onValueChange = { planText = it }, label = { Text("Procedure Completed (P)") }, modifier = Modifier.fillMaxWidth())
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                com.example.data.model.FdiConstants.indianRxTemplates.take(4).forEach { rx ->
                    FilterChip(
                        selected = rxSummary.contains(rx),
                        onClick = { rxSummary = if (rxSummary.isBlank()) rx else "$rxSummary\n$rx" },
                        label = { Text(rx.substringBefore(" (")) }
                    )
                }
            }
            OutlinedTextField(value = rxSummary, onValueChange = { rxSummary = it }, label = { Text("Rx Summary") }, modifier = Modifier.fillMaxWidth())

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = {
                        onCompleteVisitAndNote(subjective, objective, assessment, planText.ifBlank { "Consultation completed" }, rxSummary)
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Filled.MedicalServices, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Sign & Complete")
                }
                FilledTonalButton(
                    onClick = onGoToBilling,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Collect Fee")
                }
            }
        }
    }
}
