package com.example.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.People
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.model.AppointmentStatus
import com.example.data.model.Patient
import com.example.data.model.StaffRole
import com.example.data.model.formatPaiseToInr
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
import com.example.ui.theme.InfoBlue
import com.example.ui.theme.InfoBlueContainer
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.theme.SuccessGreen
import com.example.ui.theme.SuccessGreenContainer
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningAmberContainer
import com.example.ui.viewmodel.ClinicWorkspaceData
import com.example.ui.viewmodel.MainModule
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ClinicTopHeader(
    workspace: ClinicWorkspaceData,
    isOnline: Boolean,
    onSwitchBranch: (String) -> Unit,
    onSwitchRole: (StaffRole) -> Unit,
    onOpenSearch: () -> Unit,
    onOpenReportsSettings: () -> Unit,
    onSignOut: () -> Unit
) {
    var branchMenuExpanded by remember { mutableStateOf(false) }
    var roleMenuExpanded by remember { mutableStateOf(false) }

    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 2.dp,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Branch Switcher Pill
                Box {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f),
                        modifier = Modifier
                            .clickable { branchMenuExpanded = true }
                            .testTag("branch_switcher")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Apartment,
                                contentDescription = "Switch clinic branch",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = workspace.profile.activeBranchName.ifBlank { "Indiranagar Main" },
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    DropdownMenu(
                        expanded = branchMenuExpanded,
                        onDismissRequest = { branchMenuExpanded = false }
                    ) {
                        val branches = workspace.profile.branches.ifEmpty {
                            listOf("Indiranagar Main", "Koramangala Studio")
                        }
                        branches.forEach { branch ->
                            DropdownMenuItem(
                                text = { Text(branch) },
                                onClick = {
                                    branchMenuExpanded = false
                                    onSwitchBranch(branch)
                                },
                                leadingIcon = {
                                    if (branch == workspace.profile.activeBranchName) {
                                        Icon(Icons.Filled.CheckCircle, null, tint = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            )
                        }
                    }
                }

                // Quick Global Search Button
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                    modifier = Modifier
                        .weight(1f)
                        .clickable { onOpenSearch() }
                        .testTag("global_search_button")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Search,
                            contentDescription = "Search patients or phone",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Search name, +91, ID...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                // Sync Indicator
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = if (isOnline) SuccessGreenContainer else WarningAmberContainer
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = if (isOnline) Icons.Filled.CheckCircle else Icons.Filled.CloudOff,
                            contentDescription = if (isOnline) "Synced online" else "Offline cached mode",
                            tint = if (isOnline) SuccessGreen else WarningAmber,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = if (isOnline) "Synced" else "Offline",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (isOnline) SuccessGreen else WarningAmber
                        )
                    }
                }

                // Staff Role & Account Menu
                Box {
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.secondaryContainer,
                        modifier = Modifier
                            .size(36.dp)
                            .clickable { roleMenuExpanded = true }
                            .testTag("role_menu_button")
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = workspace.activeRole.shortLabel.take(2).uppercase(),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                        }
                    }
                    DropdownMenu(
                        expanded = roleMenuExpanded,
                        onDismissRequest = { roleMenuExpanded = false }
                    ) {
                        Text(
                            text = "Switch Active Role View",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                        )
                        StaffRole.entries.forEach { role ->
                            DropdownMenuItem(
                                text = { Text(role.label) },
                                onClick = {
                                    roleMenuExpanded = false
                                    onSwitchRole(role)
                                },
                                leadingIcon = {
                                    if (role == workspace.activeRole) {
                                        Icon(Icons.Filled.CheckCircle, null, tint = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            )
                        }
                        HorizontalDivider()
                        DropdownMenuItem(
                            text = { Text("Reports, Audit & Settings") },
                            leadingIcon = { Icon(Icons.Filled.Settings, null) },
                            onClick = {
                                roleMenuExpanded = false
                                onOpenReportsSettings()
                            }
                        )
                        DropdownMenuItem(
                            text = { Text("Sign Out", color = AlertRed) },
                            leadingIcon = { Icon(Icons.AutoMirrored.Filled.Logout, null, tint = AlertRed) },
                            onClick = {
                                roleMenuExpanded = false
                                onSignOut()
                            }
                        )
                    }
                }
            }
            if (!isOnline) {
                Surface(
                    color = WarningAmberContainer,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Offline · Showing last synced cache. Notes & arrivals queue safely; numbered receipts require connection.",
                        style = MaterialTheme.typography.bodySmall,
                        color = WarningAmber,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 5.dp)
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
        }
    }
}

@Composable
fun ClinicBottomNavigationBar(
    selectedModule: MainModule,
    arrivedCount: Int,
    overdueLabsCount: Int,
    duesCount: Int,
    onSelectModule: (MainModule) -> Unit
) {
    val items = listOf(
        MainModule.TODAY,
        MainModule.SCHEDULE,
        MainModule.PATIENTS,
        MainModule.BILLING,
        MainModule.LABS_STOCK
    )
    NavigationBar(
        windowInsets = WindowInsets.navigationBars,
        containerColor = MaterialTheme.colorScheme.surface,
        tonalElevation = 3.dp
    ) {
        items.forEach { module ->
            val selected = selectedModule == module
            val badgeCount = when (module) {
                MainModule.TODAY -> arrivedCount
                MainModule.BILLING -> duesCount
                MainModule.LABS_STOCK -> overdueLabsCount
                else -> 0
            }
            NavigationBarItem(
                selected = selected,
                onClick = { onSelectModule(module) },
                modifier = Modifier.testTag("nav_${module.name.lowercase()}"),
                icon = {
                    val icon = moduleIcon(module, selected)
                    if (badgeCount > 0) {
                        BadgedBox(badge = { Badge { Text(badgeCount.toString()) } }) {
                            Icon(icon, contentDescription = module.label)
                        }
                    } else {
                        Icon(icon, contentDescription = module.label)
                    }
                },
                label = {
                    Text(
                        text = module.label,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            )
        }
    }
}

@Composable
fun ClinicNavigationRail(
    selectedModule: MainModule,
    arrivedCount: Int,
    overdueLabsCount: Int,
    duesCount: Int,
    onSelectModule: (MainModule) -> Unit
) {
    NavigationRail(
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Spacer(Modifier.height(12.dp))
        MainModule.entries.forEach { module ->
            val selected = selectedModule == module
            val badgeCount = when (module) {
                MainModule.TODAY -> arrivedCount
                MainModule.BILLING -> duesCount
                MainModule.LABS_STOCK -> overdueLabsCount
                else -> 0
            }
            NavigationRailItem(
                selected = selected,
                onClick = { onSelectModule(module) },
                icon = {
                    val icon = moduleIcon(module, selected)
                    if (badgeCount > 0) {
                        BadgedBox(badge = { Badge { Text(badgeCount.toString()) } }) {
                            Icon(icon, contentDescription = module.label)
                        }
                    } else {
                        Icon(icon, contentDescription = module.label)
                    }
                },
                label = { Text(module.label) }
            )
        }
    }
}

private fun moduleIcon(module: MainModule, selected: Boolean) = when (module) {
    MainModule.TODAY -> if (selected) Icons.Filled.Home else Icons.Outlined.Home
    MainModule.SCHEDULE -> if (selected) Icons.Filled.CalendarMonth else Icons.Outlined.CalendarMonth
    MainModule.PATIENTS -> if (selected) Icons.Filled.People else Icons.Outlined.People
    MainModule.BILLING -> if (selected) Icons.Filled.Payments else Icons.Outlined.Payments
    MainModule.LABS_STOCK -> if (selected) Icons.Filled.Inventory2 else Icons.Outlined.Inventory2
    MainModule.REPORTS_SETTINGS -> Icons.Filled.Settings
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GlobalSearchSheet(
    patients: List<Patient>,
    onDismiss: () -> Unit,
    onSelectPatient: (Patient) -> Unit
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(patients, query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) patients
        else patients.filter {
            it.fullName.lowercase().contains(q) ||
                it.primaryPhone.contains(q) ||
                it.clinicCode.lowercase().contains(q)
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("Quick Patient Search", style = MaterialTheme.typography.titleLarge)
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close search")
                }
            }
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                label = { Text("Name, last 4 digits of +91, or ID (e.g. SR-1042)") },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("global_search_input")
            )
            LazyColumn(
                modifier = Modifier.height(340.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(filtered, key = { it.id }) { patient ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                onSelectPatient(patient)
                                onDismiss()
                            }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(patient.fullName, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        patient.clinicCode,
                                        style = MonoSmallStyle,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                                Text(
                                    "+91 ${patient.primaryPhone} · ${patient.phoneRelationLabel} · ${patient.ageYears}y/${patient.gender.take(1)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (patient.balanceDuePaise > 0L) {
                                StatusPill(
                                    text = "Due ${formatPaiseToInr(patient.balanceDuePaise)}",
                                    bg = WarningAmberContainer,
                                    fg = WarningAmber
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun StatusPill(text: String, bg: Color, fg: Color, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = bg,
        modifier = modifier
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

@Composable
fun AppointmentStatusBadge(statusRaw: String) {
    val status = AppointmentStatus.fromRaw(statusRaw)
    val (bg, fg) = when (status) {
        AppointmentStatus.SCHEDULED -> InfoBlueContainer to InfoBlue
        AppointmentStatus.ARRIVED -> WarningAmberContainer to WarningAmber
        AppointmentStatus.IN_TREATMENT -> MaterialTheme.colorScheme.primaryContainer to MaterialTheme.colorScheme.primary
        AppointmentStatus.COMPLETED -> SuccessGreenContainer to SuccessGreen
        AppointmentStatus.NO_SHOW -> AlertRedContainer to AlertRed
        AppointmentStatus.CANCELLED -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
    }
    StatusPill(text = status.label, bg = bg, fg = fg)
}

@Composable
fun MedicalAlertBanner(alerts: List<String>, modifier: Modifier = Modifier) {
    if (alerts.isEmpty()) return
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = AlertRedContainer,
        border = BorderStroke(1.dp, AlertRed.copy(alpha = 0.3f)),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.Warning,
                contentDescription = "Medical Alert",
                tint = AlertRed,
                modifier = Modifier.size(18.dp)
            )
            Text(
                text = "ALERT: ${alerts.joinToString("  |  ")}",
                style = MaterialTheme.typography.labelLarge,
                color = AlertRed
            )
        }
    }
}

fun formatTimeOnly(epochMs: Long): String {
    if (epochMs <= 0L) return "--:--"
    return SimpleDateFormat("hh:mm a", Locale.ENGLISH).format(Date(epochMs))
}

fun formatShortDate(epochMs: Long): String {
    if (epochMs <= 0L) return "—"
    return SimpleDateFormat("dd MMM yyyy", Locale.ENGLISH).format(Date(epochMs))
}

fun openWhatsAppReminder(context: Context, phone: String, message: String) {
    val digits = phone.filter { it.isDigit() }
    val normalized = if (digits.length == 10) "91$digits" else digits
    val encoded = URLEncoder.encode(message, "UTF-8")
    val uri = Uri.parse("https://wa.me/$normalized?text=$encoded")
    val intent = Intent(Intent.ACTION_VIEW, uri)
    try {
        context.startActivity(intent)
    } catch (_: Exception) {
        Toast.makeText(context, "Prepared WhatsApp message for +$normalized", Toast.LENGTH_SHORT).show()
    }
}
