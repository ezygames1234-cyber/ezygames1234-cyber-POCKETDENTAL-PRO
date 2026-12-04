package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.model.Patient
import com.example.data.model.PaymentRecord
import com.example.data.model.PaymentStatus
import com.example.data.model.formatPaiseToInr
import com.example.data.model.parseRupeesToPaise
import com.example.ui.components.StatusPill
import com.example.ui.theme.AlertRed
import com.example.ui.theme.AlertRedContainer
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
fun BillingScreen(
    workspace: ClinicWorkspaceData,
    onCreateInvoice: (Patient, String, Long, Long, Long, Long, Long, String) -> Unit,
    onSettlePayment: (PaymentRecord, Patient?, Long, Long, Long, String) -> Unit,
    onReversePayment: (PaymentRecord, String) -> Unit
) {
    val role = workspace.activeRole
    if (!role.canViewBilling) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Billing & Ledger Restricted", style = MaterialTheme.typography.titleLarge)
            Text(
                "Current active role (${role.label}) does not include financial register access.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        return
    }

    var filter by remember { mutableStateOf("All") }
    var showCreateInvoice by remember { mutableStateOf(false) }
    var settleTarget by remember { mutableStateOf<PaymentRecord?>(null) }
    var reverseTarget by remember { mutableStateOf<PaymentRecord?>(null) }

    val branchPayments = remember(workspace.payments, workspace.activeBranchId) {
        workspace.payments.filter { it.branchId == workspace.activeBranchId }
    }
    val totalCollectedPaise = remember(branchPayments) {
        branchPayments.filter { !it.reversed }.sumOf { it.paidPaise }
    }
    val totalUpiPaise = remember(branchPayments) {
        branchPayments.filter { !it.reversed }.sumOf { it.upiPaise }
    }
    val totalCashPaise = remember(branchPayments) {
        branchPayments.filter { !it.reversed }.sumOf { it.cashPaise }
    }
    val totalPendingPaise = remember(branchPayments) {
        branchPayments.filter { !it.reversed }.sumOf { it.remainingPaise }
    }

    val filtered = remember(branchPayments, filter) {
        when (filter) {
            "Dues" -> branchPayments.filter { !it.reversed && it.remainingPaise > 0L }
            "Paid" -> branchPayments.filter { !it.reversed && it.status == PaymentStatus.PAID.name }
            "Reversed" -> branchPayments.filter { it.reversed }
            else -> branchPayments
        }
    }

    Scaffold(
        floatingActionButton = {
            if (role.canCollectBilling && workspace.patients.isNotEmpty()) {
                FloatingActionButton(
                    onClick = { showCreateInvoice = true },
                    modifier = Modifier.testTag("billing_add_fab")
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Create invoice")
                }
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Paise-Safe Ledger KPI Header
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column {
                                Text("Collected (Paise-Safe)", style = MaterialTheme.typography.labelMedium)
                                Text(formatPaiseToInr(totalCollectedPaise), style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.primary)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Pending Dues", style = MaterialTheme.typography.labelMedium)
                                Text(formatPaiseToInr(totalPendingPaise), style = MaterialTheme.typography.titleLarge, color = WarningAmber)
                            }
                        }
                        Text(
                            text = "UPI: ${formatPaiseToInr(totalUpiPaise)}  ·  Cash: ${formatPaiseToInr(totalCashPaise)}  ·  UPI ID: ${workspace.profile.upiId}",
                            style = MonoSmallStyle,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("All", "Dues", "Paid", "Reversed").forEach { tab ->
                        FilterChip(selected = filter == tab, onClick = { filter = tab }, label = { Text(tab) })
                    }
                }
            }

            items(filtered, key = { it.id }) { pay ->
                val status = PaymentStatus.fromRaw(pay.status)
                val (bg, fg) = when {
                    pay.reversed -> AlertRedContainer to AlertRed
                    status == PaymentStatus.PAID -> SuccessGreenContainer to SuccessGreen
                    status == PaymentStatus.PARTIAL -> InfoBlueContainer to InfoBlue
                    else -> WarningAmberContainer to WarningAmber
                }
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(pay.invoiceNumber, style = MonoSmallStyle, color = MaterialTheme.colorScheme.primary)
                                if (pay.receiptNumber.isNotBlank()) {
                                    Text(pay.receiptNumber, style = MonoSmallStyle, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            StatusPill(status.label, bg, fg)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(pay.patientName, style = MaterialTheme.typography.titleMedium)
                                Text(pay.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Text(formatPaiseToInr(pay.totalPaise), style = MonoAmountStyle)
                        }
                        if (!pay.reversed && pay.paidPaise > 0L) {
                            Text(
                                text = "Paid ${formatPaiseToInr(pay.paidPaise)} (Cash ${formatPaiseToInr(pay.cashPaise)} · UPI ${formatPaiseToInr(pay.upiPaise)}" +
                                    (if (pay.upiRef.isNotBlank()) " · Ref ${pay.upiRef}" else "") + ")",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        if (pay.reversed && pay.reversalReason.isNotBlank()) {
                            Text("Reversal Reason: ${pay.reversalReason}", style = MaterialTheme.typography.bodySmall, color = AlertRed)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (!pay.reversed && pay.remainingPaise > 0L && role.canCollectBilling) {
                                Button(onClick = { settleTarget = pay }, shape = RoundedCornerShape(10.dp)) {
                                    Text("Collect ${formatPaiseToInr(pay.remainingPaise)}")
                                }
                            }
                            if (!pay.reversed && role.canReversePayment) {
                                OutlinedButton(onClick = { reverseTarget = pay }, shape = RoundedCornerShape(10.dp)) {
                                    Icon(Icons.Filled.Undo, null, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.size(4.dp))
                                    Text("Reverse")
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateInvoice && workspace.patients.isNotEmpty()) {
        var selectedPatient by remember { mutableStateOf(workspace.patients.first()) }
        CreateInvoiceSheet(
            patient = selectedPatient,
            patientsList = workspace.patients,
            onSelectPatient = { selectedPatient = it },
            upiId = workspace.profile.upiId,
            onDismiss = { showCreateInvoice = false },
            onConfirm = { desc, sub, disc, cash, upi, card, ref ->
                onCreateInvoice(selectedPatient, desc, sub, disc, cash, upi, card, ref)
                showCreateInvoice = false
            }
        )
    }

    settleTarget?.let { pay ->
        SettleSplitPaymentSheet(
            payment = pay,
            upiId = workspace.profile.upiId,
            onDismiss = { settleTarget = null },
            onConfirm = { cash, upi, card, ref ->
                val pat = workspace.patients.firstOrNull { it.id == pay.patientId }
                onSettlePayment(pay, pat, cash, upi, card, ref)
                settleTarget = null
            }
        )
    }

    reverseTarget?.let { pay ->
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { reverseTarget = null },
            title = { Text("Reverse ${pay.invoiceNumber}?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Receipts are immutable and never deleted. Enter mandatory reason for audit trail:")
                    OutlinedTextField(
                        value = reason,
                        onValueChange = { reason = it },
                        label = { Text("Reversal Reason Code (min 3 chars)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onReversePayment(pay, reason)
                        reverseTarget = null
                    },
                    enabled = reason.trim().length >= 3,
                    colors = ButtonDefaults.buttonColors(containerColor = AlertRed)
                ) {
                    Text("Confirm Reversal")
                }
            },
            dismissButton = {
                TextButton(onClick = { reverseTarget = null }) { Text("Cancel") }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateInvoiceSheet(
    patient: Patient,
    patientsList: List<Patient>? = null,
    onSelectPatient: ((Patient) -> Unit)? = null,
    upiId: String,
    onDismiss: () -> Unit,
    onConfirm: (String, Long, Long, Long, Long, Long, String) -> Unit
) {
    var description by remember { mutableStateOf("Consultation + Procedure Fee") }
    var subtotalStr by remember { mutableStateOf("2800") }
    var discountStr by remember { mutableStateOf("0") }
    var cashStr by remember { mutableStateOf("0") }
    var upiStr by remember { mutableStateOf("2800") }
    var cardStr by remember { mutableStateOf("0") }
    var upiRef by remember { mutableStateOf("") }

    val subPaise = parseRupeesToPaise(subtotalStr)
    val discPaise = parseRupeesToPaise(discountStr).coerceAtMost(subPaise)
    val totalPaise = subPaise - discPaise
    val cashPaise = parseRupeesToPaise(cashStr)
    val upiPaise = parseRupeesToPaise(upiStr)
    val cardPaise = parseRupeesToPaise(cardStr)
    val splitValid = (cashPaise + upiPaise + cardPaise) <= totalPaise && totalPaise > 0L

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Issue Invoice & Split Receipt", style = MaterialTheme.typography.titleLarge)
            if (patientsList != null && onSelectPatient != null) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    patientsList.forEach { p ->
                        FilterChip(selected = p.id == patient.id, onClick = { onSelectPatient(p) }, label = { Text(p.fullName) })
                    }
                }
            }
            OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Itemized Description") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = subtotalStr,
                    onValueChange = { subtotalStr = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Fee (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = discountStr,
                    onValueChange = { discountStr = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Discount (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
            }
            ClinicUpiQrBanner(upiId = upiId, amountText = formatPaiseToInr(totalPaise))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = cashStr,
                    onValueChange = { cashStr = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Cash (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = upiStr,
                    onValueChange = { upiStr = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("UPI (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = cardStr,
                    onValueChange = { cardStr = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Card (₹)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
            }
            if (upiPaise > 0L) {
                OutlinedTextField(value = upiRef, onValueChange = { upiRef = it }, label = { Text("UPI Reference / UTR") }, modifier = Modifier.fillMaxWidth())
            }
            Button(
                onClick = { onConfirm(description, subPaise, discPaise, cashPaise, upiPaise, cardPaise, upiRef) },
                enabled = splitValid && description.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Generate Receipt (${formatPaiseToInr(cashPaise + upiPaise + cardPaise)})")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettleSplitPaymentSheet(
    payment: PaymentRecord,
    upiId: String,
    onDismiss: () -> Unit,
    onConfirm: (Long, Long, Long, String) -> Unit
) {
    val remRupees = (payment.remainingPaise / 100L).toString()
    var cashStr by remember { mutableStateOf("0") }
    var upiStr by remember { mutableStateOf(remRupees) }
    var cardStr by remember { mutableStateOf("0") }
    var upiRef by remember { mutableStateOf("") }

    val cashPaise = parseRupeesToPaise(cashStr)
    val upiPaise = parseRupeesToPaise(upiStr)
    val cardPaise = parseRupeesToPaise(cardStr)
    val sum = cashPaise + upiPaise + cardPaise
    val valid = sum in 1L..payment.remainingPaise

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Collect Due · ${payment.patientName}", style = MaterialTheme.typography.titleLarge)
            Text("Remaining Balance: ${formatPaiseToInr(payment.remainingPaise)}", style = MonoAmountStyle, color = WarningAmber)
            ClinicUpiQrBanner(upiId = upiId, amountText = formatPaiseToInr(payment.remainingPaise))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = cashStr, onValueChange = { cashStr = it.filter { c -> c.isDigit() || c == '.' } }, label = { Text("Cash ₹") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = upiStr, onValueChange = { upiStr = it.filter { c -> c.isDigit() || c == '.' } }, label = { Text("UPI ₹") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = cardStr, onValueChange = { cardStr = it.filter { c -> c.isDigit() || c == '.' } }, label = { Text("Card ₹") }, modifier = Modifier.weight(1f))
            }
            if (upiPaise > 0L) {
                OutlinedTextField(value = upiRef, onValueChange = { upiRef = it }, label = { Text("UPI Transaction Ref") }, modifier = Modifier.fillMaxWidth())
            }
            Button(
                onClick = { onConfirm(cashPaise, upiPaise, cardPaise, upiRef) },
                enabled = valid,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Issue Receipt (${formatPaiseToInr(sum)})")
            }
        }
    }
}

@Composable
private fun ClinicUpiQrBanner(upiId: String, amountText: String) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Deterministic QR-style pattern matrix
            Canvas(modifier = Modifier.size(56.dp)) {
                val cell = size.width / 7f
                val pattern = listOf(
                    1, 1, 1, 0, 1, 1, 1,
                    1, 0, 1, 1, 1, 0, 1,
                    1, 1, 1, 0, 1, 1, 1,
                    0, 1, 0, 1, 0, 1, 0,
                    1, 1, 1, 1, 1, 0, 1,
                    1, 0, 1, 0, 1, 1, 0,
                    1, 1, 1, 0, 1, 0, 1
                )
                pattern.forEachIndexed { idx, bit ->
                    if (bit == 1) {
                        val r = idx / 7
                        val c = idx % 7
                        drawRect(
                            color = Color(0xFF0A665E),
                            topLeft = Offset(c * cell, r * cell),
                            size = Size(cell * 0.9f, cell * 0.9f)
                        )
                    }
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Icon(Icons.Filled.QrCode2, null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                    Text("Clinic Static UPI QR (0% MDR)", style = MaterialTheme.typography.titleSmall)
                }
                Text("UPI ID: $upiId", style = MonoSmallStyle)
                Text("Ask patient to scan & pay $amountText", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
