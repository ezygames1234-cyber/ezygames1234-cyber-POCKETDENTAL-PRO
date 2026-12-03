package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.model.DentitionType
import com.example.data.model.FdiConstants
import com.example.data.model.Patient
import com.example.data.model.ToothCondition
import com.example.data.model.ToothState
import com.example.data.model.parseRupeesToPaise
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
import com.example.ui.theme.InfoBlue
import com.example.ui.theme.InfoBlueContainer
import com.example.ui.theme.MonoSmallStyle
import com.example.ui.theme.SuccessGreen
import com.example.ui.theme.SuccessGreenContainer
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningAmberContainer

@Composable
fun FdiToothChartSection(
    toothStates: List<ToothState>,
    canEdit: Boolean,
    onSelectToothForEdit: (String, DentitionType, ToothState?) -> Unit
) {
    var dentition by remember { mutableStateOf(DentitionType.ADULT) }
    var editMode by remember { mutableStateOf(canEdit) }
    val stateMap = remember(toothStates) { toothStates.associateBy { it.fdiCode } }

    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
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
                Column {
                    Text("FDI Dental Chart", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = if (canEdit && editMode) "Tap any tooth to chart condition" else "Read-only view",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                if (canEdit) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Edit, null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Switch(checked = editMode, onCheckedChange = { editMode = it })
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DentitionType.entries.forEach { type ->
                    FilterChip(
                        selected = dentition == type,
                        onClick = { dentition = type },
                        label = { Text(type.label) }
                    )
                }
            }

            val upperRight = if (dentition == DentitionType.ADULT) FdiConstants.adultUpperRight else FdiConstants.primaryUpperRight
            val upperLeft = if (dentition == DentitionType.ADULT) FdiConstants.adultUpperLeft else FdiConstants.primaryUpperLeft
            val lowerRight = if (dentition == DentitionType.ADULT) FdiConstants.adultLowerRight else FdiConstants.primaryLowerRight
            val lowerLeft = if (dentition == DentitionType.ADULT) FdiConstants.adultLowerLeft else FdiConstants.primaryLowerLeft

            Text("UPPER ARCH (Q1 | Q2)", style = MonoSmallStyle, color = MaterialTheme.colorScheme.onSurfaceVariant)
            ToothArchRow(upperRight + upperLeft, stateMap, canEdit && editMode) { code ->
                onSelectToothForEdit(code, dentition, stateMap[code])
            }

            Text("LOWER ARCH (Q4 | Q3)", style = MonoSmallStyle, color = MaterialTheme.colorScheme.onSurfaceVariant)
            ToothArchRow(lowerRight + lowerLeft, stateMap, canEdit && editMode) { code ->
                onSelectToothForEdit(code, dentition, stateMap[code])
            }

            // Legend
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(
                    ToothCondition.CARIES,
                    ToothCondition.RCT,
                    ToothCondition.CROWN,
                    ToothCondition.FILLING,
                    ToothCondition.IMPLANT
                ).forEach { cond ->
                    val (bg, fg) = toothConditionColors(cond)
                    Surface(shape = RoundedCornerShape(8.dp), color = bg) {
                        Text(
                            text = cond.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = fg,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ToothArchRow(
    codes: List<String>,
    stateMap: Map<String, ToothState>,
    editable: Boolean,
    onToothTap: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        val mid = codes.size / 2
        codes.forEachIndexed { idx, code ->
            if (idx == mid) {
                Box(
                    modifier = Modifier
                        .width(2.dp)
                        .height(48.dp)
                        .background(MaterialTheme.colorScheme.outline)
                )
            }
            val state = stateMap[code]
            val condition = ToothCondition.fromRaw(state?.conditionCode ?: ToothCondition.HEALTHY.name)
            val (bg, fg) = toothConditionColors(condition)
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = bg,
                border = BorderStroke(1.dp, fg.copy(alpha = 0.35f)),
                modifier = Modifier
                    .size(width = 46.dp, height = 52.dp)
                    .clickable(enabled = editable) { onToothTap(code) }
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                    modifier = Modifier.padding(2.dp)
                ) {
                    Text(
                        text = code,
                        style = MonoSmallStyle,
                        fontWeight = FontWeight.Bold,
                        color = fg
                    )
                    Text(
                        text = if (condition == ToothCondition.HEALTHY) "OK" else condition.label.take(4),
                        style = MaterialTheme.typography.labelSmall,
                        color = fg
                    )
                }
            }
        }
    }
}

fun toothConditionColors(condition: ToothCondition): Pair<Color, Color> = when (condition) {
    ToothCondition.HEALTHY -> Color(0xFFF3F6F5) to Color(0xFF4A5B58)
    ToothCondition.CARIES -> AlertRedContainer to AlertRed
    ToothCondition.RCT -> WarningAmberContainer to WarningAmber
    ToothCondition.CROWN -> InfoBlueContainer to InfoBlue
    ToothCondition.FILLING -> SuccessGreenContainer to SuccessGreen
    ToothCondition.EXTRACTED -> Color(0xFFE2E8F0) to Color(0xFF475569)
    ToothCondition.IMPLANT -> Color(0xFFE0E7FF) to Color(0xFF3730A3)
    ToothCondition.WATCH -> Color(0xFFFEF9C3) to Color(0xFF854D0E)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ToothEditSheet(
    fdiCode: String,
    existingState: ToothState?,
    onDismiss: () -> Unit,
    onSave: (ToothCondition, String) -> Unit
) {
    var selectedCondition by remember {
        mutableStateOf(ToothCondition.fromRaw(existingState?.conditionCode ?: ToothCondition.HEALTHY.name))
    }
    var notes by remember { mutableStateOf(existingState?.surfaceNotes ?: "") }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Chart Tooth #$fdiCode", style = MaterialTheme.typography.titleLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ToothCondition.entries.forEach { cond ->
                    FilterChip(
                        selected = selectedCondition == cond,
                        onClick = { selectedCondition = cond },
                        label = { Text(cond.label) }
                    )
                }
            }
            OutlinedTextField(
                value = notes,
                onValueChange = { notes = it },
                label = { Text("Surface Findings / Canal Notes") },
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = { onSave(selectedCondition, notes) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Save Tooth #$fdiCode")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewTreatmentPlanSheet(
    patient: Patient,
    onDismiss: () -> Unit,
    onSave: (String, String, String, Long, Long, String) -> Unit
) {
    var selectedProc by remember { mutableStateOf(FdiConstants.commonProcedures[3]) }
    var fdiCode by remember { mutableStateOf("46") }
    var customFeeRupees by remember { mutableStateOf((selectedProc.second / 100L).toString()) }
    var sittings by remember { mutableStateOf("3") }
    var signConsentNow by remember { mutableStateOf(true) }
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var currentStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Create Treatment Plan & Consent", style = MaterialTheme.typography.titleLarge)

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FdiConstants.commonProcedures.forEach { proc ->
                    FilterChip(
                        selected = selectedProc.first == proc.first,
                        onClick = {
                            selectedProc = proc
                            customFeeRupees = (proc.second / 100L).toString()
                        },
                        label = { Text(proc.first) }
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = fdiCode,
                    onValueChange = { fdiCode = it.take(10) },
                    label = { Text("Tooth / Arch") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = customFeeRupees,
                    onValueChange = { customFeeRupees = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Estimate (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1.4f)
                )
                OutlinedTextField(
                    value = sittings,
                    onValueChange = { sittings = it.filter { c -> c.isDigit() }.take(2) },
                    label = { Text("Sittings") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(0.9f)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.Draw, null, tint = MaterialTheme.colorScheme.primary)
                    Text("Capture Patient Touchscreen Consent", style = MaterialTheme.typography.titleSmall)
                }
                Switch(checked = signConsentNow, onCheckedChange = { signConsentNow = it })
            }

            if (signConsentNow) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Column {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(110.dp)
                                .pointerInput(Unit) {
                                    detectDragGestures(
                                        onDragStart = { offset -> currentStroke = listOf(offset) },
                                        onDrag = { change, _ ->
                                            change.consume()
                                            currentStroke = currentStroke + change.position
                                        },
                                        onDragEnd = {
                                            if (currentStroke.isNotEmpty()) {
                                                strokes.add(currentStroke)
                                                currentStroke = emptyList()
                                            }
                                        }
                                    )
                                }
                        ) {
                            Canvas(modifier = Modifier.matchParentSize()) {
                                (strokes + listOf(currentStroke)).forEach { pts ->
                                    if (pts.size > 1) {
                                        val path = Path().apply {
                                            moveTo(pts.first().x, pts.first().y)
                                            pts.drop(1).forEach { lineTo(it.x, it.y) }
                                        }
                                        drawPath(path, Color(0xFF0A665E), style = Stroke(width = 5f, cap = StrokeCap.Round))
                                    }
                                }
                            }
                            if (strokes.isEmpty() && currentStroke.isEmpty()) {
                                Text(
                                    text = "Sign consent here (${patient.fullName})",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.align(Alignment.Center)
                                )
                            }
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp),
                            horizontalArrangement = Arrangement.End
                        ) {
                            OutlinedButton(onClick = { strokes.clear() }) {
                                Text("Clear Signature")
                            }
                        }
                    }
                }
            }

            Button(
                onClick = {
                    val feePaise = parseRupeesToPaise(customFeeRupees)
                    onSave(
                        "${selectedProc.first} (#$fdiCode)",
                        fdiCode.ifBlank { "Full" },
                        selectedProc.first,
                        feePaise,
                        (sittings.toLongOrNull() ?: 1L).coerceAtLeast(1L),
                        if (signConsentNow) patient.fullName else ""
                    )
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(if (signConsentNow) "Lock Consent & Start Plan" else "Save Estimate")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SoapAndRxSheet(
    title: String,
    parentNoteId: String? = null,
    onDismiss: () -> Unit,
    onSave: (String, String, String, String, String, Boolean) -> Unit
) {
    var subjective by remember { mutableStateOf("") }
    var objective by remember { mutableStateOf("") }
    var assessment by remember { mutableStateOf("") }
    var planText by remember { mutableStateOf("") }
    var rxSummary by remember { mutableStateOf("") }
    var signAndLock by remember { mutableStateOf(true) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge)

            if (parentNoteId == null) {
                OutlinedTextField(
                    value = subjective,
                    onValueChange = { subjective = it },
                    label = { Text("S · Subjective (Chief Complaint)") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = objective,
                    onValueChange = { objective = it },
                    label = { Text("O · Objective (Clinical Findings / RVG)") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = assessment,
                    onValueChange = { assessment = it },
                    label = { Text("A · Assessment / Diagnosis") },
                    modifier = Modifier.fillMaxWidth()
                )
            }
            OutlinedTextField(
                value = planText,
                onValueChange = { planText = it },
                label = { Text(if (parentNoteId != null) "Addendum Details" else "P · Procedure Performed / Plan") },
                modifier = Modifier.fillMaxWidth()
            )

            Text("1-Tap Indian Rx Templates", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FdiConstants.indianRxTemplates.forEach { drug ->
                    FilterChip(
                        selected = rxSummary.contains(drug),
                        onClick = {
                            rxSummary = if (rxSummary.isBlank()) drug else "$rxSummary\n$drug"
                        },
                        leadingIcon = { Icon(Icons.Filled.Medication, null, modifier = Modifier.size(16.dp)) },
                        label = { Text(drug.substringBefore(" (")) }
                    )
                }
            }

            OutlinedTextField(
                value = rxSummary,
                onValueChange = { rxSummary = it },
                label = { Text("Prescription (Rx)") },
                modifier = Modifier.fillMaxWidth(),
                minLines = 2
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(if (signAndLock) Icons.Filled.Lock else Icons.Filled.Edit, null)
                    Text("Sign & Lock Note (Append-only)", style = MaterialTheme.typography.titleSmall)
                }
                Switch(checked = signAndLock, onCheckedChange = { signAndLock = it })
            }

            Button(
                onClick = { onSave(subjective, objective, assessment, planText, rxSummary, signAndLock) },
                enabled = planText.isNotBlank() || subjective.isNotBlank() || rxSummary.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Filled.CheckCircle, null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (signAndLock) "Sign & Save Clinical Record" else "Save Draft")
            }
        }
    }
}
