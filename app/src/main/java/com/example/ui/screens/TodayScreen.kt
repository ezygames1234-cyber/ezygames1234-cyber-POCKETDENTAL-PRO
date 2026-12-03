package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.model.Appointment
import com.example.data.model.AppointmentStatus
import com.example.data.model.LabCaseStatus
import com.example.data.model.PaymentStatus
import com.example.data.model.formatPaiseToInr
import com.example.ui.components.AppointmentStatusBadge
import com.example.ui.components.StatusPill
import com.example.ui.components.formatTimeOnly
import com.example.ui.components.openWhatsAppReminder
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
import com.example.ui.theme.MonoAmountStyle
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.theme.SuccessGreen
import com.example.ui.theme.SuccessGreenContainer
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningAmberContainer
import com.example.ui.viewmodel.ClinicWorkspaceData

@Composable
fun TodayScreen(
    workspace: ClinicWorkspaceData,
    onOpenPatient: (String) -> Unit,
    onMarkArrived: (Appointment) -> Unit,
    onStartVisit: (Appointment) -> Unit,
    onMarkNoShow: (Appointment) -> Unit,
    onOpenBillingForPatient: (String) -> Unit,
    onQuickNewPatient: () -> Unit,
    onQuickBookSlot: () -> Unit,
    onOpenLabsAndStock: () -> Unit
) {
    val context = LocalContext.current
    val branchId = workspace.activeBranchId
    val now = System.currentTimeMillis()
    val role = workspace.activeRole

    val branchAppointments = remember(workspace.appointments, branchId) {
        workspace.appointments.filter { it.branchId == branchId }
    }
    val arrivedLobby = remember(branchAppointments) {
        branchAppointments.filter { it.status == AppointmentStatus.ARRIVED.name }
    }
    val overdueLabs = remember(workspace.labCases, branchId, now) {
        workspace.labCases.filter {
            it.branchId == branchId &&
                it.status == LabCaseStatus.SENT.name &&
                it.dueAtEpochMs <= now
        }
    }
    val duesToday = remember(workspace.payments, branchId) {
        workspace.payments.filter {
            it.branchId == branchId &&
                !it.reversed &&
                (it.status == PaymentStatus.DUE.name || it.status == PaymentStatus.PARTIAL.name)
        }
    }
    val lowStockItems = remember(workspace.inventory, branchId) {
        workspace.inventory.filter { it.branchId == branchId && it.isLowStock }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Role & Clinic Hero Summary Row
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = workspace.profile.clinicName,
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    Text(
                        text = "${role.label} Queue · ${branchAppointments.size} visits today",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        // Quick 1-Tap Action Strip
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                FilledTonalButton(
                    onClick = onQuickNewPatient,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("today_new_patient_button"),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Filled.PersonAdd, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("New Patient")
                }
                Button(
                    onClick = onQuickBookSlot,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("today_book_slot_button"),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Filled.Add, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Book Slot")
                }
            }
        }

        // Immediate Attention Queue (Red / Amber Priority Cards)
        if (arrivedLobby.isNotEmpty() || overdueLabs.isNotEmpty() || duesToday.isNotEmpty()) {
            item {
                Text(
                    text = "IMMEDIATE ATTENTION",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        items(arrivedLobby, key = { "arrived_${it.id}" }) { appt ->
            val waitMinutes = if (appt.arrivedAtEpochMs > 0L) {
                ((now - appt.arrivedAtEpochMs) / 60_000L).coerceAtLeast(0L)
            } else 0L
            val isLongWait = waitMinutes >= 15L
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (isLongWait) AlertRedContainer else WarningAmberContainer,
                border = BorderStroke(1.dp, (if (isLongWait) AlertRed else WarningAmber).copy(alpha = 0.35f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenPatient(appt.patientId) }
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Timer,
                            contentDescription = "Waiting in lobby",
                            tint = if (isLongWait) AlertRed else WarningAmber
                        )
                        Column {
                            Text(
                                text = "${appt.patientName} · Waiting ${waitMinutes}m",
                                style = MaterialTheme.typography.titleMedium,
                                color = if (isLongWait) AlertRed else WarningAmber
                            )
                            Text(
                                text = "${appt.chairName} · ${appt.doctorName.substringBefore(" (")}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                    if (role.canEditClinical || role == com.example.data.model.StaffRole.ASSISTANT) {
                        FilledTonalButton(
                            onClick = { onStartVisit(appt) },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("Start Visit")
                        }
                    }
                }
            }
        }

        items(overdueLabs, key = { "lab_${it.id}" }) { lab ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = AlertRedContainer,
                border = BorderStroke(1.dp, AlertRed.copy(alpha = 0.3f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenLabsAndStock() }
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(Icons.Filled.Science, contentDescription = "Overdue lab", tint = AlertRed)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Lab Overdue: ${lab.vendorName}",
                            style = MaterialTheme.typography.titleSmall,
                            color = AlertRed
                        )
                        Text(
                            text = "${lab.patientName} · ${lab.workType} (#${lab.fdiCode}, Shade ${lab.shade})",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    StatusPill("Due", AlertRed, MaterialTheme.colorScheme.onError)
                }
            }
        }

        if (role.canViewBilling) {
            items(duesToday, key = { "due_${it.id}" }) { pay ->
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = WarningAmberContainer,
                    border = BorderStroke(1.dp, WarningAmber.copy(alpha = 0.3f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenBillingForPatient(pay.patientId) }
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(Icons.Filled.Payments, contentDescription = "Instalment due", tint = WarningAmber)
                            Column {
                                Text(
                                    text = "Due Today: ${pay.patientName}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = WarningAmber
                                )
                                Text(
                                    text = pay.description,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                        Text(
                            text = formatPaiseToInr(pay.remainingPaise),
                            style = MonoAmountStyle,
                            color = WarningAmber
                        )
                    }
                }
            }
        }

        // Chronological Schedule
        item {
            Spacer(Modifier.height(4.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "CHRONOLOGICAL SCHEDULE",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "${branchAppointments.count { it.status == AppointmentStatus.COMPLETED.name }}/${branchAppointments.size} Done",
                    style = MonoSmallStyle,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        if (branchAppointments.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.img_dental_empty_1796248489360),
                            contentDescription = "No visits scheduled",
                            modifier = Modifier.height(140.dp),
                            contentScale = ContentScale.Fit
                        )
                        Text("No appointments booked in this branch yet", style = MaterialTheme.typography.titleMedium)
                        Button(onClick = onQuickBookSlot) {
                            Text("Schedule First Patient")
                        }
                    }
                }
            }
        } else {
            items(branchAppointments, key = { it.id }) { appt ->
                val patient = workspace.patients.firstOrNull { it.id == appt.patientId }
                TodayAppointmentCard(
                    appointment = appt,
                    medicalAlerts = patient?.medicalAlerts ?: emptyList(),
                    canCollectBilling = role.canCollectBilling,
                    onOpenPatient = { onOpenPatient(appt.patientId) },
                    onMarkArrived = { onMarkArrived(appt) },
                    onStartVisit = { onStartVisit(appt) },
                    onCollectFee = { onOpenBillingForPatient(appt.patientId) },
                    onMarkNoShow = { onMarkNoShow(appt) },
                    onSendWhatsApp = {
                        openWhatsAppReminder(
                            context,
                            appt.patientPhone,
                            "Namaste ${appt.patientName}, reminder from ${workspace.profile.clinicName} for your dental appointment at ${formatTimeOnly(appt.startsAtEpochMs)} with ${appt.doctorName.substringBefore(" (")}."
                        )
                    }
                )
            }
        }

        // Task & Alert Summary Footer
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "OPERATIONAL ALERTS SUMMARY",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        SummaryChip(
                            label = "Low Stock",
                            value = "${lowStockItems.size} items",
                            isAlert = lowStockItems.isNotEmpty(),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onOpenLabsAndStock() }
                        )
                        SummaryChip(
                            label = "Overdue Labs",
                            value = "${overdueLabs.size} cases",
                            isAlert = overdueLabs.isNotEmpty(),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onOpenLabsAndStock() }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TodayAppointmentCard(
    appointment: Appointment,
    medicalAlerts: List<String>,
    canCollectBilling: Boolean,
    onOpenPatient: () -> Unit,
    onMarkArrived: () -> Unit,
    onStartVisit: () -> Unit,
    onCollectFee: () -> Unit,
    onMarkNoShow: () -> Unit,
    onSendWhatsApp: () -> Unit
) {
    val status = AppointmentStatus.fromRaw(appointment.status)
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenPatient() }
            .testTag("today_appt_${appointment.id}")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.primaryContainer
                    ) {
                        Text(
                            text = formatTimeOnly(appointment.startsAtEpochMs),
                            style = MonoSmallStyle,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                    Text(
                        text = "${appointment.chairName} · ${appointment.durationMinutes}m",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                AppointmentStatusBadge(appointment.status)
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = appointment.patientName,
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (medicalAlerts.isNotEmpty()) {
                        StatusPill(
                            text = "! ${medicalAlerts.first()}",
                            bg = AlertRedContainer,
                            fg = AlertRed
                        )
                    }
                }
                Text(
                    text = "${appointment.doctorName} · +91 ${appointment.patientPhone}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (appointment.chiefComplaint.isNotBlank()) {
                    Text(
                        text = appointment.chiefComplaint,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }

            // 1-Tap Lifecycle Action Strip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                when (status) {
                    AppointmentStatus.SCHEDULED -> {
                        Button(
                            onClick = onMarkArrived,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.Check, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Mark Arrived")
                        }
                        OutlinedButton(
                            onClick = onMarkNoShow,
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("No-Show")
                        }
                    }
                    AppointmentStatus.ARRIVED, AppointmentStatus.IN_TREATMENT -> {
                        Button(
                            onClick = onStartVisit,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.MedicalServices, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (status == AppointmentStatus.IN_TREATMENT) "Resume Visit" else "Start Visit")
                        }
                        if (canCollectBilling) {
                            FilledTonalButton(
                                onClick = onCollectFee,
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Collect Fee")
                            }
                        }
                    }
                    AppointmentStatus.COMPLETED -> {
                        if (canCollectBilling) {
                            FilledTonalButton(
                                onClick = onCollectFee,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Billing & Receipt")
                            }
                        }
                        OutlinedButton(
                            onClick = onSendWhatsApp,
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("wa.me Summary")
                        }
                    }
                    AppointmentStatus.NO_SHOW, AppointmentStatus.CANCELLED -> {
                        OutlinedButton(
                            onClick = onSendWhatsApp,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("Send wa.me Re-book Link")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SummaryChip(
    label: String,
    value: String,
    isAlert: Boolean,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (isAlert) WarningAmberContainer else SuccessGreenContainer,
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = if (isAlert) Icons.Filled.Warning else Icons.Filled.CalendarToday,
                contentDescription = null,
                tint = if (isAlert) WarningAmber else SuccessGreen,
                modifier = Modifier.size(18.dp)
            )
            Column {
                Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    value,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (isAlert) WarningAmber else SuccessGreen
                )
            }
        }
    }
}
