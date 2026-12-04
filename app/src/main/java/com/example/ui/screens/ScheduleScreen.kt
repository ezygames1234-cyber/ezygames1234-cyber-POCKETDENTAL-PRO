package com.example.ui.screens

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.EventRepeat
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.model.Appointment
import com.example.data.model.AppointmentStatus
import com.example.data.model.FdiConstants
import com.example.data.model.Patient
import com.example.ui.components.AppointmentStatusBadge
import com.example.ui.components.formatShortDate
import com.example.ui.components.formatTimeOnly
import com.example.ui.components.openWhatsAppReminder
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.viewmodel.ClinicWorkspaceData
import java.util.Calendar

@Composable
fun ScheduleScreen(
    workspace: ClinicWorkspaceData,
    showBookDialogInitially: Boolean,
    onDismissInitialBook: () -> Unit,
    onOpenPatient: (String) -> Unit,
    onFindConflicts: (String, String, Long, Long, String?) -> List<Appointment>,
    onBookAppointment: (Patient, String, String, Long, Long, String, String) -> Unit,
    onRescheduleAppointment: (Appointment, Long, String, String) -> Unit,
    onUpdateStatus: (Appointment, AppointmentStatus) -> Unit
) {
    val context = LocalContext.current
    val branchId = workspace.activeBranchId
    val canManage = workspace.activeRole.canManageSchedule

    var selectedChair by remember { mutableStateOf("All Chairs") }
    var showBookSheet by remember(showBookDialogInitially) { mutableStateOf(showBookDialogInitially) }
    var rescheduleTarget by remember { mutableStateOf<Appointment?>(null) }
    var noShowPromptAppt by remember { mutableStateOf<Appointment?>(null) }

    val filtered = remember(workspace.appointments, branchId, selectedChair) {
        workspace.appointments.filter { appt ->
            appt.branchId == branchId &&
                (selectedChair == "All Chairs" || appt.chairName == selectedChair)
        }
    }

    Scaffold(
        floatingActionButton = {
            if (canManage && workspace.patients.isNotEmpty()) {
                FloatingActionButton(
                    onClick = { showBookSheet = true },
                    modifier = Modifier.testTag("schedule_add_fab")
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Book appointment")
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                (listOf("All Chairs") + FdiConstants.clinicChairs).forEach { chair ->
                    FilterChip(
                        selected = selectedChair == chair,
                        onClick = { selectedChair = chair },
                        label = { Text(chair) }
                    )
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(filtered, key = { it.id }) { appt ->
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenPatient(appt.patientId) }
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${formatShortDate(appt.startsAtEpochMs)} · ${formatTimeOnly(appt.startsAtEpochMs)}",
                                    style = MonoSmallStyle,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                AppointmentStatusBadge(appt.status)
                            }
                            Text(appt.patientName, style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "${appt.chairName} · ${appt.doctorName}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (appt.conflictOverrideReason.isNotBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = AlertRedContainer
                                ) {
                                    Text(
                                        text = "Conflict Override: ${appt.conflictOverrideReason}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = AlertRed,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            if (canManage && appt.status != AppointmentStatus.COMPLETED.name) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { rescheduleTarget = appt },
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Icon(Icons.Filled.EventRepeat, null, modifier = Modifier.padding(end = 4.dp))
                                        Text("Reschedule")
                                    }
                                    if (appt.status == AppointmentStatus.SCHEDULED.name) {
                                        OutlinedButton(
                                            onClick = {
                                                onUpdateStatus(appt, AppointmentStatus.NO_SHOW)
                                                noShowPromptAppt = appt
                                            },
                                            shape = RoundedCornerShape(10.dp)
                                        ) {
                                            Text("No-Show")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showBookSheet && workspace.patients.isNotEmpty()) {
        BookAppointmentSheet(
            patients = workspace.patients,
            onDismiss = {
                showBookSheet = false
                onDismissInitialBook()
            },
            onFindConflicts = onFindConflicts,
            onConfirmBook = { pat, doc, chair, startMs, dur, complaint, override ->
                onBookAppointment(pat, doc, chair, startMs, dur, complaint, override)
                showBookSheet = false
                onDismissInitialBook()
            }
        )
    }

    rescheduleTarget?.let { target ->
        RescheduleSheet(
            appointment = target,
            onDismiss = { rescheduleTarget = null },
            onConfirm = { newStart, newDoc, newChair ->
                onRescheduleAppointment(target, newStart, newDoc, newChair)
                rescheduleTarget = null
            }
        )
    }

    noShowPromptAppt?.let { appt ->
        AlertDialog(
            onDismissRequest = { noShowPromptAppt = null },
            title = { Text("Send Re-engage WhatsApp?") },
            text = {
                Text("${appt.patientName} was marked No-Show. Open wa.me with a polite reschedule message?")
            },
            confirmButton = {
                Button(onClick = {
                    openWhatsAppReminder(
                        context,
                        appt.patientPhone,
                        "Namaste ${appt.patientName}, we missed you at ${workspace.profile.clinicName} today. Reply to pick a convenient new dental slot."
                    )
                    noShowPromptAppt = null
                }) {
                    Text("Send wa.me Link")
                }
            },
            dismissButton = {
                TextButton(onClick = { noShowPromptAppt = null }) {
                    Text("Skip")
                }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BookAppointmentSheet(
    patients: List<Patient>,
    onDismiss: () -> Unit,
    onFindConflicts: (String, String, Long, Long, String?) -> List<Appointment>,
    onConfirmBook: (Patient, String, String, Long, Long, String, String) -> Unit
) {
    var selectedPatient by remember { mutableStateOf(patients.first()) }
    var selectedDoctor by remember { mutableStateOf(FdiConstants.clinicDoctors.first()) }
    var selectedChair by remember { mutableStateOf(FdiConstants.clinicChairs.first()) }
    var selectedHour by remember { mutableIntStateOf(11) }
    var selectedMinute by remember { mutableIntStateOf(0) }
    var dayOffset by remember { mutableIntStateOf(0) }
    var complaint by remember { mutableStateOf("") }
    var overrideReason by remember { mutableStateOf("") }

    val startsAtMs = remember(dayOffset, selectedHour, selectedMinute) {
        Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, dayOffset)
            set(Calendar.HOUR_OF_DAY, selectedHour)
            set(Calendar.MINUTE, selectedMinute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    val conflicts = remember(selectedDoctor, selectedChair, startsAtMs) {
        onFindConflicts(selectedDoctor, selectedChair, startsAtMs, 30L, null)
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Book Appointment", style = MaterialTheme.typography.titleLarge)

            Text("Patient", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                patients.forEach { pat ->
                    FilterChip(
                        selected = pat.id == selectedPatient.id,
                        onClick = { selectedPatient = pat },
                        label = { Text(pat.fullName) }
                    )
                }
            }

            Text("Doctor", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FdiConstants.clinicDoctors.forEach { doc ->
                    FilterChip(
                        selected = doc == selectedDoctor,
                        onClick = { selectedDoctor = doc },
                        label = { Text(doc.substringBefore(" (")) }
                    )
                }
            }

            Text("Chair & Day", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FdiConstants.clinicChairs.forEach { chair ->
                    FilterChip(
                        selected = chair == selectedChair,
                        onClick = { selectedChair = chair },
                        label = { Text(chair) }
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0 to "Today", 1 to "Tomorrow", 3 to "+3 Days").forEach { (offset, label) ->
                    FilterChip(
                        selected = dayOffset == offset,
                        onClick = { dayOffset = offset },
                        label = { Text(label) }
                    )
                }
            }

            Text("Time Slot", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(9 to 30, 10 to 30, 11 to 0, 12 to 0, 15 to 0, 16 to 30, 18 to 0).forEach { (h, m) ->
                    val label = String.format("%02d:%02d", h, m)
                    FilterChip(
                        selected = selectedHour == h && selectedMinute == m,
                        onClick = {
                            selectedHour = h
                            selectedMinute = m
                        },
                        label = { Text(label) }
                    )
                }
            }

            if (conflicts.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = AlertRedContainer,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Filled.Warning, null, tint = AlertRed)
                            Text(
                                text = "Slot Conflict Detected!",
                                style = MaterialTheme.typography.titleSmall,
                                color = AlertRed
                            )
                        }
                        Text(
                            text = "${conflicts.first().doctorName.substringBefore(" (")} / ${conflicts.first().chairName} already booked with ${conflicts.first().patientName}. Pick another slot or enter override reason:",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        OutlinedTextField(
                            value = overrideReason,
                            onValueChange = { overrideReason = it },
                            label = { Text("Override Reason (e.g. Emergency pain)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

            OutlinedTextField(
                value = complaint,
                onValueChange = { complaint = it },
                label = { Text("Chief Complaint / Procedure") },
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = {
                    onConfirmBook(
                        selectedPatient,
                        selectedDoctor,
                        selectedChair,
                        startsAtMs,
                        30L,
                        complaint.ifBlank { "Dental Consultation" },
                        if (conflicts.isNotEmpty()) overrideReason else ""
                    )
                },
                enabled = conflicts.isEmpty() || overrideReason.trim().length >= 3,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(if (conflicts.isNotEmpty()) "Override & Book" else "Confirm Booking")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RescheduleSheet(
    appointment: Appointment,
    onDismiss: () -> Unit,
    onConfirm: (Long, String, String) -> Unit
) {
    var dayOffset by remember { mutableIntStateOf(1) }
    var selectedHour by remember { mutableIntStateOf(11) }
    var selectedDoctor by remember { mutableStateOf(appointment.doctorName) }
    var selectedChair by remember { mutableStateOf(appointment.chairName) }

    val newStartMs = remember(dayOffset, selectedHour) {
        Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, dayOffset)
            set(Calendar.HOUR_OF_DAY, selectedHour)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Reschedule ${appointment.patientName}", style = MaterialTheme.typography.titleLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0 to "Today", 1 to "Tomorrow", 3 to "+3 Days", 7 to "+1 Week").forEach { (offset, label) ->
                    FilterChip(selected = dayOffset == offset, onClick = { dayOffset = offset }, label = { Text(label) })
                }
            }
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(10, 11, 12, 16, 17, 18).forEach { h ->
                    FilterChip(selected = selectedHour == h, onClick = { selectedHour = h }, label = { Text("${h}:00") })
                }
            }
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FdiConstants.clinicChairs.forEach { ch ->
                    FilterChip(selected = selectedChair == ch, onClick = { selectedChair = ch }, label = { Text(ch) })
                }
            }
            Spacer(Modifier.height(4.dp))
            Button(
                onClick = { onConfirm(newStartMs, selectedDoctor, selectedChair) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Save Reschedule (Audit Logged)")
            }
        }
    }
}
