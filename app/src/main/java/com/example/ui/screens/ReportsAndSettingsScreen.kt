package com.example.ui.screens

import android.content.Intent
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.data.model.AppointmentStatus
import com.example.data.model.StaffRole
import com.example.data.model.formatPaiseToInr
import com.example.ui.theme.MonoAmountStyle
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.viewmodel.ClinicWorkspaceData

@Composable
fun ReportsAndSettingsScreen(
    workspace: ClinicWorkspaceData,
    onSwitchRole: (StaffRole) -> Unit,
    onSaveSettings: (String, String) -> Unit,
    onBuildExportJson: () -> String,
    onNavigateToBilling: () -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val role = workspace.activeRole
    var clinicNameInput by remember(workspace.profile.clinicName) { mutableStateOf(workspace.profile.clinicName) }
    var upiInput by remember(workspace.profile.upiId) { mutableStateOf(workspace.profile.upiId) }

    val totalCollected = remember(workspace.payments) {
        workspace.payments.filter { !it.reversed }.sumOf { it.paidPaise }
    }
    val totalPending = remember(workspace.payments) {
        workspace.payments.filter { !it.reversed }.sumOf { it.remainingPaise }
    }
    val completedVisits = remember(workspace.appointments) {
        workspace.appointments.count { it.status == AppointmentStatus.COMPLETED.name }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Reports, Permissions & Settings", style = MaterialTheme.typography.headlineMedium)
        }

        // Click-to-drill Practice Metrics
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MetricTile(
                    label = "Revenue Collected",
                    value = formatPaiseToInr(totalCollected),
                    modifier = Modifier.weight(1f),
                    onClick = onNavigateToBilling
                )
                MetricTile(
                    label = "Pending Dues",
                    value = formatPaiseToInr(totalPending),
                    modifier = Modifier.weight(1f),
                    onClick = onNavigateToBilling
                )
            }
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MetricTile(
                    label = "Total Patients",
                    value = workspace.patients.size.toString(),
                    modifier = Modifier.weight(1f),
                    onClick = {}
                )
                MetricTile(
                    label = "Completed Visits",
                    value = completedVisits.toString(),
                    modifier = Modifier.weight(1f),
                    onClick = {}
                )
            }
        }

        // Role-Based Access Switcher
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Filled.Security, null, tint = MaterialTheme.colorScheme.primary)
                        Text("Role-Specific Views & Permissions", style = MaterialTheme.typography.titleMedium)
                    }
                    Text(
                        "Preview module access across Indian clinic roles (Owner, Reception, Dentist, Assistant, Accountant):",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        StaffRole.entries.forEach { r ->
                            FilterChip(
                                selected = r == role,
                                onClick = { onSwitchRole(r) },
                                label = { Text(r.label) }
                            )
                        }
                    }
                    Text(
                        text = "Clinical Edit: ${if (role.canEditClinical) "Yes" else "No"} · Billing Collect: ${if (role.canCollectBilling) "Yes" else "No"} · Reversals: ${if (role.canReversePayment) "Yes" else "No"}",
                        style = MonoSmallStyle,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        // Practice Settings (Owner)
        if (role.canManageStaffAndSettings) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Filled.Settings, null, tint = MaterialTheme.colorScheme.primary)
                            Text("Practice & UPI Settings", style = MaterialTheme.typography.titleMedium)
                        }
                        OutlinedTextField(
                            value = clinicNameInput,
                            onValueChange = { clinicNameInput = it },
                            label = { Text("Clinic Name") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = upiInput,
                            onValueChange = { upiInput = it },
                            label = { Text("Clinic Static UPI ID (0% MDR)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = { onSaveSettings(clinicNameInput, upiInput) },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("Save Practice Config")
                        }
                    }
                }
            }
        }

        // Zero Lock-In Data Export
        if (role.canFullExport) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f))
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Zero Lock-In Data Ownership", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Export patients, invoices, split payments, and lab cases as a structured JSON archive anytime.",
                            style = MaterialTheme.typography.bodySmall
                        )
                        Button(
                            onClick = {
                                val json = onBuildExportJson()
                                val intent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, "${workspace.profile.clinicName} - Practice Export")
                                    putExtra(Intent.EXTRA_TEXT, json)
                                }
                                context.startActivity(Intent.createChooser(intent, "Export Practice Archive"))
                            },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.Download, null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Export Complete Practice Data")
                        }
                    }
                }
            }
        }

        // Immutable Audit Trail
        if (role.canViewAuditAndExport) {
            item {
                Text("Immutable Audit Trail (${workspace.auditLogs.size})", style = MaterialTheme.typography.titleMedium)
            }
            items(workspace.auditLogs.take(20), key = { it.id }) { log ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(log.action, style = MonoSmallStyle, color = MaterialTheme.colorScheme.primary)
                            Text(log.actorRole, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(log.summary, style = MaterialTheme.typography.bodySmall)
                        if (log.reason.isNotBlank()) {
                            Text("Reason: ${log.reason}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary)
                        }
                    }
                }
            }
        }

        item {
            OutlinedButton(
                onClick = onSignOut,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Sign Out of Clinic Account")
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MonoAmountStyle, color = MaterialTheme.colorScheme.primary)
        }
    }
}
