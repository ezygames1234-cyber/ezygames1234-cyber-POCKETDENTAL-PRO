package com.example.ui.screens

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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.model.InventoryItem
import com.example.data.model.LabCase
import com.example.data.model.LabCaseStatus
import com.example.data.model.Patient
import com.example.ui.components.StatusPill
import com.example.ui.components.formatShortDate
import com.example.ui.components.openWhatsAppReminder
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LabsAndInventoryScreen(
    workspace: ClinicWorkspaceData,
    onCreateLabCase: (Patient, String, String, String, String, Long) -> Unit,
    onUpdateLabStatus: (LabCase, LabCaseStatus) -> Unit,
    onAdjustStock: (InventoryItem, Long) -> Unit,
    onAddStockItem: (String, String, String, Long, Long) -> Unit
) {
    val context = LocalContext.current
    val role = workspace.activeRole
    val canEdit = role.canManageLabsAndStock
    var selectedSegment by remember { mutableIntStateOf(0) } // 0 = Labs, 1 = Stock
    var showAddLab by remember { mutableStateOf(false) }
    var showAddStock by remember { mutableStateOf(false) }

    val branchLabs = remember(workspace.labCases, workspace.activeBranchId) {
        workspace.labCases.filter { it.branchId == workspace.activeBranchId }
    }
    val branchStock = remember(workspace.inventory, workspace.activeBranchId) {
        workspace.inventory.filter { it.branchId == workspace.activeBranchId }
    }

    Scaffold(
        floatingActionButton = {
            if (canEdit) {
                FloatingActionButton(
                    onClick = {
                        if (selectedSegment == 0 && workspace.patients.isNotEmpty()) showAddLab = true
                        else if (selectedSegment == 1) showAddStock = true
                    },
                    modifier = Modifier.testTag("labs_stock_fab")
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Add lab order or consumable")
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            SingleChoiceSegmentedButtonRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                SegmentedButton(
                    selected = selectedSegment == 0,
                    onClick = { selectedSegment = 0 },
                    shape = SegmentedButtonDefaults.itemShape(0, 2)
                ) {
                    Text("Lab Cases (${branchLabs.size})")
                }
                SegmentedButton(
                    selected = selectedSegment == 1,
                    onClick = { selectedSegment = 1 },
                    shape = SegmentedButtonDefaults.itemShape(1, 2)
                ) {
                    Text("Consumables (${branchStock.count { it.isLowStock }} Low)")
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (selectedSegment == 0) {
                    items(branchLabs, key = { it.id }) { lab ->
                        val pat = workspace.patients.firstOrNull { it.id == lab.patientId }
                        LabCaseCard(
                            labCase = lab,
                            canUpdate = canEdit,
                            onAdvanceStatus = { next -> onUpdateLabStatus(lab, next) },
                            onSendWhatsApp = {
                                if (pat != null) {
                                    openWhatsAppReminder(
                                        context,
                                        pat.primaryPhone,
                                        "Namaste ${pat.fullName}, your ${lab.workType} (#${lab.fdiCode}) is ready at ${workspace.profile.clinicName}. Please call to confirm your fitting slot!"
                                    )
                                }
                            }
                        )
                    }
                } else {
                    items(branchStock, key = { it.id }) { item ->
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(
                                1.dp,
                                if (item.isLowStock) AlertRed.copy(alpha = 0.45f) else MaterialTheme.colorScheme.outlineVariant
                            )
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(item.name, style = MaterialTheme.typography.titleMedium)
                                        if (item.isLowStock) {
                                            StatusPill("Low Stock", AlertRedContainer, AlertRed)
                                        }
                                    }
                                    Text(
                                        "${item.category} · Min threshold: ${item.minThresholdQty} ${item.unit}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (canEdit) {
                                        IconButton(onClick = { onAdjustStock(item, -1L) }) {
                                            Icon(Icons.Filled.Remove, contentDescription = "Decrease stock")
                                        }
                                    }
                                    Text(
                                        text = "${item.currentQty}",
                                        style = MaterialTheme.typography.titleMedium,
                                        modifier = Modifier.padding(horizontal = 6.dp)
                                    )
                                    if (canEdit) {
                                        IconButton(onClick = { onAdjustStock(item, 1L) }) {
                                            Icon(Icons.Filled.Add, contentDescription = "Increase stock")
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

    if (showAddLab && workspace.patients.isNotEmpty()) {
        var selectedPatient by remember { mutableStateOf(workspace.patients.first()) }
        CreateLabCaseSheet(
            patient = selectedPatient,
            patientsList = workspace.patients,
            onSelectPatient = { selectedPatient = it },
            onDismiss = { showAddLab = false },
            onConfirm = { fdi, vendor, work, shade, days ->
                onCreateLabCase(selectedPatient, fdi, vendor, work, shade, days)
                showAddLab = false
            }
        )
    }

    if (showAddStock) {
        AddInventorySheet(
            onDismiss = { showAddStock = false },
            onConfirm = { name, cat, unit, qty, min ->
                onAddStockItem(name, cat, unit, qty, min)
                showAddStock = false
            }
        )
    }
}

@Composable
fun LabCaseCard(
    labCase: LabCase,
    canUpdate: Boolean,
    onAdvanceStatus: (LabCaseStatus) -> Unit,
    onSendWhatsApp: () -> Unit
) {
    val now = System.currentTimeMillis()
    val status = LabCaseStatus.fromRaw(labCase.status)
    val isOverdue = status == LabCaseStatus.SENT && labCase.dueAtEpochMs <= now
    val (bg, fg) = when {
        isOverdue -> AlertRedContainer to AlertRed
        status == LabCaseStatus.SENT -> WarningAmberContainer to WarningAmber
        status == LabCaseStatus.RECEIVED -> InfoBlueContainer to InfoBlue
        else -> SuccessGreenContainer to SuccessGreen
    }
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, if (isOverdue) AlertRed.copy(alpha = 0.45f) else MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Filled.Science, null, tint = fg, modifier = Modifier.size(18.dp))
                    Text(labCase.patientName, style = MaterialTheme.typography.titleMedium)
                    Text("#${labCase.fdiCode}", style = MonoSmallStyle, color = MaterialTheme.colorScheme.primary)
                }
                StatusPill(if (isOverdue) "Overdue" else status.label, bg, fg)
            }
            Text("${labCase.workType} · Shade ${labCase.shade} · ${labCase.vendorName}", style = MaterialTheme.typography.bodyMedium)
            Text(
                "Sent: ${formatShortDate(labCase.sentAtEpochMs)} · Due: ${formatShortDate(labCase.dueAtEpochMs)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (canUpdate && status == LabCaseStatus.SENT) {
                    Button(onClick = { onAdvanceStatus(LabCaseStatus.RECEIVED) }, shape = RoundedCornerShape(10.dp)) {
                        Icon(Icons.Filled.CheckCircle, null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Mark Received")
                    }
                }
                if (canUpdate && status == LabCaseStatus.RECEIVED) {
                    FilledTonalButton(onClick = { onAdvanceStatus(LabCaseStatus.FITTED) }, shape = RoundedCornerShape(10.dp)) {
                        Text("Mark Fitted")
                    }
                    OutlinedButton(onClick = onSendWhatsApp, shape = RoundedCornerShape(10.dp)) {
                        Text("Notify Patient (wa.me)")
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateLabCaseSheet(
    patient: Patient,
    patientsList: List<Patient>? = null,
    onSelectPatient: ((Patient) -> Unit)? = null,
    onDismiss: () -> Unit,
    onConfirm: (String, String, String, String, Long) -> Unit
) {
    var fdi by remember { mutableStateOf("21") }
    var vendor by remember { mutableStateOf("Apex Dental Lab") }
    var workType by remember { mutableStateOf("Zirconia Crown") }
    var shade by remember { mutableStateOf("A2") }
    var dueDays by remember { mutableStateOf("5") }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Create Lab Order", style = MaterialTheme.typography.titleLarge)
            if (patientsList != null && onSelectPatient != null) {
                Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    patientsList.forEach { p ->
                        FilterChip(selected = p.id == patient.id, onClick = { onSelectPatient(p) }, label = { Text(p.fullName) })
                    }
                }
            }
            OutlinedTextField(value = vendor, onValueChange = { vendor = it }, label = { Text("Lab Vendor") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = workType, onValueChange = { workType = it }, label = { Text("Prosthesis / Work Type") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = fdi, onValueChange = { fdi = it }, label = { Text("Tooth #") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = shade, onValueChange = { shade = it }, label = { Text("Shade") }, modifier = Modifier.weight(1f))
                OutlinedTextField(
                    value = dueDays,
                    onValueChange = { dueDays = it.filter { c -> c.isDigit() } },
                    label = { Text("Due Days") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
            }
            Button(
                onClick = { onConfirm(fdi, vendor, workType, shade, (dueDays.toLongOrNull() ?: 5L).coerceAtLeast(1L)) },
                enabled = vendor.isNotBlank() && workType.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Send to Lab")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddInventorySheet(
    onDismiss: () -> Unit,
    onConfirm: (String, String, String, Long, Long) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("Consumables") }
    var unit by remember { mutableStateOf("Boxes") }
    var qty by remember { mutableStateOf("10") }
    var minQty by remember { mutableStateOf("4") }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Add Clinic Consumable", style = MaterialTheme.typography.titleLarge)
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Item Name (e.g. Endoflas Paste)") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = category, onValueChange = { category = it }, label = { Text("Category") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = unit, onValueChange = { unit = it }, label = { Text("Unit") }, modifier = Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = qty, onValueChange = { qty = it.filter { c -> c.isDigit() } }, label = { Text("Opening Qty") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = minQty, onValueChange = { minQty = it.filter { c -> c.isDigit() } }, label = { Text("Low Alert At") }, modifier = Modifier.weight(1f))
            }
            Button(
                onClick = { onConfirm(name, category, unit, qty.toLongOrNull() ?: 0L, minQty.toLongOrNull() ?: 5L) },
                enabled = name.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Save Stock Item")
            }
        }
    }
}
