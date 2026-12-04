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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FamilyRestroom
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.model.Patient
import com.example.data.model.formatPaiseToInr
import com.example.ui.components.StatusPill
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
import com.example.ui.theme.InfoBlue
import com.example.ui.theme.InfoBlueContainer
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningAmberContainer
import com.example.ui.viewmodel.ClinicWorkspaceData

@Composable
fun PatientsScreen(
    workspace: ClinicWorkspaceData,
    showNewPatientInitially: Boolean,
    onDismissInitialNewPatient: () -> Unit,
    onOpenPatient: (String) -> Unit,
    onRegisterPatient: (String, String, String, Long, String, String, List<String>) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var showNewSheet by remember(showNewPatientInitially) { mutableStateOf(showNewPatientInitially) }
    var prefilledPhone by remember { mutableStateOf("") }

    val phoneCounts = remember(workspace.patients) {
        workspace.patients.groupingBy { it.primaryPhone }.eachCount()
    }

    val filtered = remember(workspace.patients, search) {
        val q = search.trim().lowercase()
        if (q.isEmpty()) workspace.patients
        else workspace.patients.filter {
            it.fullName.lowercase().contains(q) ||
                it.primaryPhone.contains(q) ||
                it.clinicCode.lowercase().contains(q)
        }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    prefilledPhone = ""
                    showNewSheet = true
                },
                modifier = Modifier.testTag("patients_add_fab")
            ) {
                Icon(Icons.Filled.PersonAdd, contentDescription = "Register new patient")
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                label = { Text("Search patients by name, +91 digits, or clinic code") },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            )

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(filtered, key = { it.id }) { patient ->
                    val familyCount = phoneCounts[patient.primaryPhone] ?: 1
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenPatient(patient.id) }
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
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
                                    Text(patient.fullName, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        patient.clinicCode,
                                        style = MonoSmallStyle,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                                if (patient.balanceDuePaise > 0L && workspace.activeRole.canViewBilling) {
                                    StatusPill(
                                        text = "Due ${formatPaiseToInr(patient.balanceDuePaise)}",
                                        bg = WarningAmberContainer,
                                        fg = WarningAmber
                                    )
                                }
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "+91 ${patient.primaryPhone} · ${patient.ageYears}y ${patient.gender}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (familyCount > 1) {
                                    StatusPill(
                                        text = "Family ($familyCount) · ${patient.phoneRelationLabel}",
                                        bg = InfoBlueContainer,
                                        fg = InfoBlue
                                    )
                                }
                            }

                            if (patient.medicalAlerts.isNotEmpty()) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(Icons.Filled.Warning, null, tint = AlertRed, modifier = Modifier.height(14.dp))
                                    Text(
                                        text = patient.medicalAlerts.joinToString(" · "),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = AlertRed
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showNewSheet) {
        NewPatientSheet(
            existingPatients = workspace.patients,
            initialPhone = prefilledPhone,
            onDismiss = {
                showNewSheet = false
                onDismissInitialNewPatient()
            },
            onRegister = { name, phone, relation, age, gender, address, alerts ->
                onRegisterPatient(name, phone, relation, age, gender, address, alerts)
                showNewSheet = false
                onDismissInitialNewPatient()
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewPatientSheet(
    existingPatients: List<Patient>,
    initialPhone: String,
    onDismiss: () -> Unit,
    onRegister: (String, String, String, Long, String, String, List<String>) -> Unit
) {
    var phone by remember { mutableStateOf(initialPhone) }
    var fullName by remember { mutableStateOf("") }
    var relationLabel by remember { mutableStateOf("Self") }
    var ageText by remember { mutableStateOf("32") }
    var gender by remember { mutableStateOf("Female") }
    var address by remember { mutableStateOf("") }
    var selectedAlerts by remember { mutableStateOf(setOf<String>()) }

    val cleanPhone = phone.filter { it.isDigit() }
    val linkedFamily = remember(existingPatients, cleanPhone) {
        if (cleanPhone.length >= 6) {
            existingPatients.filter { it.primaryPhone.contains(cleanPhone) }
        } else emptyList()
    }

    val commonAlerts = listOf(
        "Penicillin Allergy",
        "Diabetes",
        "Hypertension",
        "Blood Thinners",
        "Latex Sensitivity",
        "Pregnancy"
    )

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Register Patient", style = MaterialTheme.typography.titleLarge)

            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it.filter { c -> c.isDigit() }.take(10) },
                label = { Text("10-digit Mobile (+91)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("new_patient_phone")
            )

            if (linkedFamily.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = InfoBlueContainer,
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
                            Icon(Icons.Filled.FamilyRestroom, null, tint = InfoBlue)
                            Text(
                                text = "Shared Family Number Detected",
                                style = MaterialTheme.typography.titleSmall,
                                color = InfoBlue
                            )
                        }
                        Text(
                            text = "Linked to: ${linkedFamily.joinToString { it.fullName }}. Choose relationship to add family member:",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf("Spouse", "Child", "Parent", "Sibling").forEach { rel ->
                                FilterChip(
                                    selected = relationLabel == rel,
                                    onClick = { relationLabel = rel },
                                    label = { Text(rel) }
                                )
                            }
                        }
                    }
                }
            }

            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text("Full Name") },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("new_patient_name")
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = ageText,
                    onValueChange = { ageText = it.filter { c -> c.isDigit() }.take(3) },
                    label = { Text("Age") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Row(
                    modifier = Modifier
                        .weight(2f)
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf("Female", "Male", "Other").forEach { g ->
                        FilterChip(
                            selected = gender == g,
                            onClick = { gender = g },
                            label = { Text(g) }
                        )
                    }
                }
            }

            OutlinedTextField(
                value = address,
                onValueChange = { address = it },
                label = { Text("Locality / Address (Optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Text("Medical Alerts", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                commonAlerts.forEach { alert ->
                    val selected = alert in selectedAlerts
                    FilterChip(
                        selected = selected,
                        onClick = {
                            selectedAlerts = if (selected) selectedAlerts - alert else selectedAlerts + alert
                        },
                        label = { Text(alert) }
                    )
                }
            }

            Spacer(Modifier.height(4.dp))
            Button(
                onClick = {
                    val finalRelation = if (linkedFamily.isNotEmpty() && relationLabel == "Self") "Family Member" else relationLabel
                    onRegister(
                        fullName.trim(),
                        cleanPhone,
                        finalRelation,
                        ageText.toLongOrNull() ?: 30L,
                        gender,
                        address.trim(),
                        selectedAlerts.toList()
                    )
                },
                enabled = fullName.trim().isNotEmpty() && cleanPhone.length >= 10,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("save_patient_button"),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(if (linkedFamily.isNotEmpty()) "Add Family Member" else "Save Patient")
            }
        }
    }
}
