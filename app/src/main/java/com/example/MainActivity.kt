package com.example

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.auth.attemptAutoSignIn
import com.example.auth.signOut
import com.example.data.model.AppointmentStatus
import com.example.data.model.LabCaseStatus
import com.example.data.model.PaymentStatus
import com.example.data.repository.ClinicRepository
import com.example.ui.components.ClinicBottomNavigationBar
import com.example.ui.components.ClinicHelpDialog
import com.example.ui.components.helpGuideFor
import com.example.ui.components.ClinicNavigationRail
import com.example.ui.components.ClinicTopHeader
import com.example.ui.components.GlobalSearchSheet
import com.example.ui.screens.ActiveVisitModal
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.BillingScreen
import com.example.ui.screens.LabsAndInventoryScreen
import com.example.ui.screens.PatientWorkspaceScreen
import com.example.ui.screens.PatientsScreen
import com.example.ui.screens.ReportsAndSettingsScreen
import com.example.ui.screens.ScheduleScreen
import com.example.ui.screens.TodayScreen
import com.example.ui.theme.DentDeskTheme
import com.example.ui.viewmodel.ClinicViewModel
import com.example.ui.viewmodel.MainModule
import com.example.ui.viewmodel.UiState
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            DentDeskTheme {
                AppContent()
            }
        }
    }
}

private fun FirebaseAuth.authStateFlow(): Flow<FirebaseUser?> = callbackFlow {
    val listener = FirebaseAuth.AuthStateListener { auth ->
        trySend(auth.currentUser)
    }
    addAuthStateListener(listener)
    awaitClose { removeAuthStateListener(listener) }
}

@Composable
fun AppContent(auth: FirebaseAuth = Firebase.auth) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember { CredentialManager.create(context) }

    val currentUser by auth.authStateFlow().collectAsStateWithLifecycle(initialValue = auth.currentUser)

    LaunchedEffect(Unit) {
        if (auth.currentUser == null) {
            attemptAutoSignIn(
                context = context,
                credentialManager = credentialManager,
                onAuthSuccess = {},
                onUnauthenticated = {},
                scope = scope
            )
        }
    }

    val user = currentUser
    if (user == null) {
        AuthScreen(onAuthSuccess = {})
    } else {
        key(user.uid) {
            ClinicPracticeShell(
                currentUserId = user.uid,
                onSignOut = {
                    signOut(credentialManager = credentialManager, scope = scope)
                }
            )
        }
    }
}

@Composable
private fun ClinicPracticeShell(
    currentUserId: String,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val viewModel: ClinicViewModel = viewModel(
        key = currentUserId,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY]) {
                    "APPLICATION_KEY missing from CreationExtras"
                }
                val databaseId = app.getString(R.string.firestore_database_id)
                val db = FirebaseFirestore.getInstance(databaseId)
                ClinicViewModel(ClinicRepository(db), currentUserId)
            }
        }
    )

    val workspaceUi by viewModel.workspaceState.collectAsStateWithLifecycle()
    val selectedModule by viewModel.selectedModule.collectAsStateWithLifecycle()
    val selectedPatientId by viewModel.selectedPatientId.collectAsStateWithLifecycle()
    val activeVisitApptId by viewModel.activeVisitAppointmentId.collectAsStateWithLifecycle()
    val isSearchOpen by viewModel.isSearchSheetOpen.collectAsStateWithLifecycle()
    val isOnline = rememberConnectivityState(context)

    var showNewPatientTrigger by remember { mutableStateOf(false) }
    var showBookSlotTrigger by remember { mutableStateOf(false) }
    var patientInitialTab by remember { mutableIntStateOf(0) }
    var helpOpen by remember { mutableStateOf(false) }
    var helpWelcome by remember { mutableStateOf(false) }
    var helpStepIndex by remember { mutableIntStateOf(0) }

    LaunchedEffect(currentUserId) {
        val prefs = context.getSharedPreferences("pocketdental_help", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("welcome_shown", false)) helpWelcome = true
    }

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(Unit) {
        viewModel.toastEvents.collect { msg ->
            snackbarHostState.showSnackbar(msg)
        }
    }

    if (selectedPatientId == null && selectedModule != MainModule.TODAY) {
        BackHandler { viewModel.selectModule(MainModule.TODAY) }
    }

    when (val state = workspaceUi) {
        is UiState.Loading -> {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CircularProgressIndicator()
                    Text("Syncing clinic workspace...", style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        is UiState.Error -> {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("Sync Error", style = MaterialTheme.typography.titleLarge)
                    Text(state.message, style = MaterialTheme.typography.bodyMedium)
                    Button(onClick = onSignOut) {
                        Text("Sign Out & Retry")
                    }
                }
            }
        }

        is UiState.Success -> {
            val data = state.data
            val now = System.currentTimeMillis()
            val branchId = data.activeBranchId
            val arrivedCount = data.appointments.count {
                it.branchId == branchId && it.status == AppointmentStatus.ARRIVED.name
            }
            val overdueLabsCount = data.labCases.count {
                it.branchId == branchId && it.status == LabCaseStatus.SENT.name && it.dueAtEpochMs <= now
            }
            val duesCount = data.payments.count {
                it.branchId == branchId && !it.reversed &&
                    (it.status == PaymentStatus.DUE.name || it.status == PaymentStatus.PARTIAL.name)
            }

            BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                val useRail = maxWidth >= 600.dp

                Scaffold(
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    floatingActionButton = {
                        FloatingActionButton(
                            onClick = {
                                helpWelcome = false
                                helpStepIndex = 0
                                helpOpen = true
                            },
                            containerColor = MaterialTheme.colorScheme.primary
                        ) {
                            Icon(Icons.Filled.HelpOutline, contentDescription = "Help for current screen")
                        }
                    },
                    topBar = {
                        ClinicTopHeader(
                            workspace = data,
                            isOnline = isOnline,
                            onSwitchBranch = { viewModel.switchBranch(it) },
                            onSwitchRole = { viewModel.switchRole(it) },
                            onOpenSearch = { viewModel.setSearchOpen(true) },
                            onOpenReportsSettings = { viewModel.selectModule(MainModule.REPORTS_SETTINGS) },
                            onSignOut = onSignOut
                        )
                    },
                    bottomBar = {
                        if (!useRail && selectedPatientId == null) {
                            ClinicBottomNavigationBar(
                                selectedModule = selectedModule,
                                arrivedCount = arrivedCount,
                                overdueLabsCount = overdueLabsCount,
                                duesCount = duesCount,
                                onSelectModule = { viewModel.selectModule(it) }
                            )
                        }
                    }
                ) { innerPadding ->
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                    ) {
                        if (useRail && selectedPatientId == null) {
                            ClinicNavigationRail(
                                selectedModule = selectedModule,
                                arrivedCount = arrivedCount,
                                overdueLabsCount = overdueLabsCount,
                                duesCount = duesCount,
                                onSelectModule = { viewModel.selectModule(it) }
                            )
                        }

                        Box(modifier = Modifier.weight(1f)) {
                            val activePatient = data.patients.firstOrNull { it.id == selectedPatientId }
                            if (activePatient != null) {
                                PatientWorkspaceScreen(
                                    patient = activePatient,
                                    workspace = data,
                                    initialTab = patientInitialTab,
                                    onBack = { viewModel.closePatientWorkspace() },
                                    onSwitchPatient = { patId ->
                                        patientInitialTab = 0
                                        viewModel.openPatientWorkspace(patId)
                                    },
                                    onChartTooth = { dentition, code, cond, notes ->
                                        viewModel.updateToothChart(
                                            patientId = activePatient.id,
                                            dentitionType = dentition,
                                            fdiCode = code,
                                            condition = cond,
                                            surfaceNotes = notes,
                                            updatedBy = data.activeRole.label,
                                            branchId = branchId,
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onCreatePlan = { title, fdi, proc, feePaise, sittings, signedBy ->
                                        viewModel.createTreatmentPlan(
                                            branchId = branchId,
                                            patient = activePatient,
                                            doctorName = "Dr. Ananya Deshmukh",
                                            title = title,
                                            fdiCode = fdi,
                                            procedureName = proc,
                                            unitFeePaise = feePaise,
                                            gstBps = 0L,
                                            sittingsPlanned = sittings,
                                            consentSignedBy = signedBy,
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onAdvancePlan = { plan ->
                                        viewModel.advancePlanSitting(plan, actorRole = data.activeRole)
                                    },
                                    onSaveSoapNote = { apptId, s, o, a, p, rx, signed, parentId ->
                                        viewModel.saveClinicalNote(
                                            patientId = activePatient.id,
                                            appointmentId = apptId,
                                            authorName = "Dr. Ananya Deshmukh",
                                            subjective = s,
                                            objective = o,
                                            assessment = a,
                                            planText = p,
                                            rxSummary = rx,
                                            signed = signed,
                                            parentNoteId = parentId,
                                            branchId = branchId,
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onAttachFile = { uri, type ->
                                        viewModel.attachPatientPhoto(
                                            context = context,
                                            patientId = activePatient.id,
                                            uri = uri,
                                            fileType = type,
                                            notes = "",
                                            branchId = branchId,
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onCreateInvoice = { desc, sub, disc, cash, upi, card, ref ->
                                        viewModel.createInvoiceAndCollect(
                                            branchId = branchId,
                                            patient = activePatient,
                                            description = desc,
                                            subtotalPaise = sub,
                                            discountPaise = disc,
                                            gstBps = 0L,
                                            cashPaise = cash,
                                            upiPaise = upi,
                                            cardPaise = card,
                                            upiRef = ref,
                                            collectedBy = data.activeRole.shortLabel,
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onOpenBillingTab = {
                                        viewModel.closePatientWorkspace()
                                        viewModel.selectModule(MainModule.BILLING)
                                    },
                                    onCreateLabCase = { fdi, vendor, work, shade, days ->
                                        viewModel.createLabCase(
                                            branchId = branchId,
                                            patient = activePatient,
                                            fdiCode = fdi,
                                            vendorName = vendor,
                                            workType = work,
                                            shade = shade,
                                            dueInDays = days,
                                            notes = "",
                                            actorRole = data.activeRole
                                        )
                                    },
                                    onUpdateLabStatus = { lab, next ->
                                        viewModel.updateLabStatus(lab, next, data.activeRole)
                                    }
                                )
                            } else {
                                when (selectedModule) {
                                    MainModule.TODAY -> TodayScreen(
                                        workspace = data,
                                        onOpenPatient = { patId ->
                                            patientInitialTab = 0
                                            viewModel.openPatientWorkspace(patId)
                                        },
                                        onMarkArrived = { appt ->
                                            viewModel.updateAppointmentStatus(appt, AppointmentStatus.ARRIVED, data.activeRole)
                                        },
                                        onStartVisit = { appt ->
                                            if (appt.status == AppointmentStatus.ARRIVED.name) {
                                                viewModel.updateAppointmentStatus(appt, AppointmentStatus.IN_TREATMENT, data.activeRole)
                                            }
                                            viewModel.openActiveVisit(appt.id)
                                        },
                                        onMarkNoShow = { appt ->
                                            viewModel.updateAppointmentStatus(appt, AppointmentStatus.NO_SHOW, data.activeRole)
                                        },
                                        onOpenBillingForPatient = { patId ->
                                            patientInitialTab = 5
                                            viewModel.openPatientWorkspace(patId)
                                        },
                                        onQuickNewPatient = {
                                            showNewPatientTrigger = true
                                            viewModel.selectModule(MainModule.PATIENTS)
                                        },
                                        onQuickBookSlot = {
                                            showBookSlotTrigger = true
                                            viewModel.selectModule(MainModule.SCHEDULE)
                                        },
                                        onOpenLabsAndStock = {
                                            viewModel.selectModule(MainModule.LABS_STOCK)
                                        }
                                    )

                                    MainModule.SCHEDULE -> ScheduleScreen(
                                        workspace = data,
                                        showBookDialogInitially = showBookSlotTrigger,
                                        onDismissInitialBook = { showBookSlotTrigger = false },
                                        onOpenPatient = { patId ->
                                            patientInitialTab = 0
                                            viewModel.openPatientWorkspace(patId)
                                        },
                                        onFindConflicts = { doc, chair, start, dur, ignoreId ->
                                            viewModel.findConflicts(data.appointments, branchId, doc, chair, start, dur, ignoreId)
                                        },
                                        onBookAppointment = { pat, doc, chair, start, dur, complaint, override ->
                                            viewModel.bookAppointment(
                                                branchId, pat, doc, chair, start, dur, complaint, override, data.activeRole
                                            )
                                        },
                                        onRescheduleAppointment = { appt, newStart, newDoc, newChair ->
                                            viewModel.rescheduleAppointment(appt, newStart, newDoc, newChair, data.activeRole)
                                        },
                                        onUpdateStatus = { appt, status ->
                                            viewModel.updateAppointmentStatus(appt, status, data.activeRole)
                                        }
                                    )

                                    MainModule.PATIENTS -> PatientsScreen(
                                        workspace = data,
                                        showNewPatientInitially = showNewPatientTrigger,
                                        onDismissInitialNewPatient = { showNewPatientTrigger = false },
                                        onOpenPatient = { patId ->
                                            patientInitialTab = 0
                                            viewModel.openPatientWorkspace(patId)
                                        },
                                        onRegisterPatient = { name, phone, rel, age, gender, addr, alerts ->
                                            viewModel.registerPatient(
                                                branchId, name, phone, rel, age, gender, addr, alerts, data.activeRole
                                            ) { patId ->
                                                patientInitialTab = 0
                                                viewModel.openPatientWorkspace(patId)
                                            }
                                        }
                                    )

                                    MainModule.BILLING -> BillingScreen(
                                        workspace = data,
                                        onCreateInvoice = { pat, desc, sub, disc, cash, upi, card, ref ->
                                            viewModel.createInvoiceAndCollect(
                                                branchId, pat, desc, sub, disc, 0L, cash, upi, card, ref,
                                                data.activeRole.shortLabel, data.activeRole
                                            )
                                        },
                                        onSettlePayment = { pay, pat, cash, upi, card, ref ->
                                            viewModel.settleDuePayment(
                                                pay, pat, cash, upi, card, ref, data.activeRole.shortLabel, data.activeRole
                                            )
                                        },
                                        onReversePayment = { pay, reason ->
                                            viewModel.reversePayment(pay, reason, data.activeRole)
                                        }
                                    )

                                    MainModule.LABS_STOCK -> LabsAndInventoryScreen(
                                        workspace = data,
                                        onCreateLabCase = { pat, fdi, vendor, work, shade, days ->
                                            viewModel.createLabCase(branchId, pat, fdi, vendor, work, shade, days, "", data.activeRole)
                                        },
                                        onUpdateLabStatus = { lab, next ->
                                            viewModel.updateLabStatus(lab, next, data.activeRole)
                                        },
                                        onAdjustStock = { item, delta ->
                                            viewModel.adjustInventory(item, delta, data.activeRole)
                                        },
                                        onAddStockItem = { name, cat, unit, qty, min ->
                                            viewModel.addInventoryItem(branchId, name, cat, unit, qty, min, data.activeRole)
                                        }
                                    )

                                    MainModule.REPORTS_SETTINGS -> ReportsAndSettingsScreen(
                                        workspace = data,
                                        onSwitchRole = { viewModel.switchRole(it) },
                                        onSaveSettings = { name, upi -> viewModel.updatePracticeSettings(name, upi) },
                                        onBuildExportJson = { viewModel.buildPracticeExportJson(data) },
                                        onNavigateToBilling = { viewModel.selectModule(MainModule.BILLING) },
                                        onSignOut = onSignOut
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (helpOpen || helpWelcome) {
                val guide = helpGuideFor(selectedModule, selectedPatientId != null)
                ClinicHelpDialog(
                    content = guide,
                    stepIndex = helpStepIndex,
                    welcome = helpWelcome,
                    onStepChange = { helpStepIndex = it },
                    onDismiss = {
                        helpOpen = false
                        helpWelcome = false
                        context.getSharedPreferences("pocketdental_help", Context.MODE_PRIVATE)
                            .edit().putBoolean("welcome_shown", true).apply()
                    },
                    onOpenHandbook = { openProductHandbook(context) },
                    onStart = {
                        helpWelcome = false
                        helpOpen = true
                        helpStepIndex = 0
                        context.getSharedPreferences("pocketdental_help", Context.MODE_PRIVATE)
                            .edit().putBoolean("welcome_shown", true).apply()
                    }
                )
            }

            if (isSearchOpen) {
                GlobalSearchSheet(
                    patients = data.patients,
                    onDismiss = { viewModel.setSearchOpen(false) },
                    onSelectPatient = { pat ->
                        patientInitialTab = 0
                        viewModel.openPatientWorkspace(pat.id)
                    }
                )
            }

            activeVisitApptId?.let { apptId ->
                val appt = data.appointments.firstOrNull { it.id == apptId }
                if (appt != null) {
                    val pat = data.patients.firstOrNull { it.id == appt.patientId }
                    ActiveVisitModal(
                        appointment = appt,
                        patient = pat,
                        onDismiss = { viewModel.closeActiveVisit() },
                        onOpenFullChart = {
                            viewModel.closeActiveVisit()
                            patientInitialTab = 2
                            viewModel.openPatientWorkspace(appt.patientId)
                        },
                        onCompleteVisitAndNote = { s, o, a, p, rx ->
                            viewModel.saveClinicalNote(
                                patientId = appt.patientId,
                                appointmentId = appt.id,
                                authorName = appt.doctorName.substringBefore(" ("),
                                subjective = s,
                                objective = o,
                                assessment = a,
                                planText = p,
                                rxSummary = rx,
                                signed = true,
                                parentNoteId = null,
                                branchId = branchId,
                                actorRole = data.activeRole
                            )
                            viewModel.updateAppointmentStatus(appt, AppointmentStatus.COMPLETED, data.activeRole)
                            viewModel.closeActiveVisit()
                        },
                        onGoToBilling = {
                            viewModel.closeActiveVisit()
                            patientInitialTab = 5
                            viewModel.openPatientWorkspace(appt.patientId)
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun rememberConnectivityState(context: Context): Boolean {
    val cm = remember { context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager }
    var isConnected by remember {
        mutableStateOf(
            cm.getNetworkCapabilities(cm.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        )
    }
    DisposableEffect(cm) {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                isConnected = true
            }

            override fun onLost(network: Network) {
                isConnected = false
            }
        }
        try {
            cm.registerDefaultNetworkCallback(callback)
        } catch (_: Exception) {
            isConnected = true
        }
        onDispose {
            try {
                cm.unregisterNetworkCallback(callback)
            } catch (_: Exception) {
            }
        }
    }
    return isConnected
}


private fun openProductHandbook(context: Context) {
    try {
        val handbookDir = File(context.cacheDir, "help").apply { mkdirs() }
        val handbookFile = File(handbookDir, "POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf")
        if (!handbookFile.exists() || handbookFile.length() == 0L) {
            context.assets.open("help/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf").use { input ->
                handbookFile.outputStream().use { output -> input.copyTo(output) }
            }
        }
        val uri: Uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            handbookFile
        )
        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/pdf")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(viewIntent, "Open POCKETDENTAL PRO handbook"))
    } catch (_: Exception) {
        Toast.makeText(context, "No PDF viewer found. Please install a PDF reader and try again.", Toast.LENGTH_LONG).show()
    }
}
