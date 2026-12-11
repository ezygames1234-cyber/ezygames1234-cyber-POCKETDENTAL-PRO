"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import DesktopFdiOdontogram from "./desktop-fdi-odontogram";
import DesktopFdiComparison from "./desktop-fdi-comparison";
import Tooth3DViewer from "../patients/[id]/tooth-3d-viewer";

type LocalSession = { userId: string; practiceId: string; role: string; username: string; fullName: string; clinicName: string };
type Patient = { id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; medicalAlerts: string[]; branchName: string | null; createdAt: string };
type Branch = { id: string; name: string };
type LocalPaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "OTHER";

export default function DesktopWorkspacePage() {
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState("daily");
  const [hasOwner, setHasOwner] = useState(false);
  const [session, setSession] = useState<LocalSession | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [clinicSettings, setClinicSettings] = useState<any>(null);
  const [clinicDraft, setClinicDraft] = useState({ name: "", address: "", phone: "", email: "", timezone: "Asia/Kolkata", currency: "INR" });
  const [newBranchName, setNewBranchName] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportRange, setReportRange] = useState({ from: new Date(Date.now()-29*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}), to: new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}) });
  const [dashboardReport, setDashboardReport] = useState<any>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [syncSummary, setSyncSummary] = useState<{ total: number; byStatus: Record<string, number> } | null>(null);
  const [syncSummaryBusy, setSyncSummaryBusy] = useState(false);
  const [teamDraft, setTeamDraft] = useState({ username: "", fullName: "", role: "dentist", password: "" });
  const [teamResetPasswords, setTeamResetPasswords] = useState<Record<string,string>>({});
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupStatus, setBackupStatus] = useState("");
  const [patientTransferPassphrase, setPatientTransferPassphrase] = useState("");
  const [patientTransferStatus, setPatientTransferStatus] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [patientName, setPatientName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("Female");
  const [branchId, setBranchId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [medicalAlerts, setMedicalAlerts] = useState("");
  const [patientAddress, setPatientAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [phoneRelationLabel, setPhoneRelationLabel] = useState("Self");
  const [whatsappOptOut, setWhatsappOptOut] = useState(false);
  const [patientSearchBranch, setPatientSearchBranch] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientSearch, setPatientSearch] = useState("");
  const [includeArchivedPatients, setIncludeArchivedPatients] = useState(false);
  const [showPatientEdit, setShowPatientEdit] = useState(false);
  const [patientEditDraft, setPatientEditDraft] = useState({fullName:"",phone:"",dateOfBirth:"",gender:"Prefer not to say",address:"",emergencyContact:"",phoneRelationLabel:"Self",medicalAlerts:"",whatsappOptOut:false,branchId:""});
  const [patientDetail, setPatientDetail] = useState<any>(null);
  const [clinicalNotes, setClinicalNotes] = useState<any[]>([]);
  const [chartSessions, setChartSessions] = useState<any[]>([]);
  const [surfaceItems, setSurfaceItems] = useState<any[]>([]);
  const [comparisonSessionId, setComparisonSessionId] = useState("");
  const [comparisonItems, setComparisonItems] = useState<any[]>([]);
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const [radiographs, setRadiographs] = useState<any[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [paymentDraft, setPaymentDraft] = useState<{ invoiceId: string; amountRupees: string; paymentMethod: LocalPaymentMethod; reference: string }>({ invoiceId: "", amountRupees: "", paymentMethod: "UPI", reference: "" });
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<any[]>([]);
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState("");
  const [inventoryDraft, setInventoryDraft] = useState({ itemName: "", category: "Dental material", unit: "PCS", reorderQuantity: "0" });
  const [stockDraft, setStockDraft] = useState({ itemId: "", movementType: "STOCK_IN", quantity: "1", notes: "" });
  const [consumeDraft, setConsumeDraft] = useState({ orderId: "", itemId: "", quantity: "1", notes: "" });
  const [labDraft, setLabDraft] = useState({ workType: "Zirconia Crown", restorationMaterial: "Zirconia", shade: "", fdiCode: "", labName: "", technicianName: "", dueDate: "", feeRupees: "0", instructions: "", treatmentPlanId: "" });
  const [selectedLabWorkTypes, setSelectedLabWorkTypes] = useState<string[]>(["Zirconia Crown"]);
  const [customLabWorkType, setCustomLabWorkType] = useState("");
  const [labMaterialPreset, setLabMaterialPreset] = useState("Zirconia");
  const [customLabMaterial, setCustomLabMaterial] = useState("");
  const [customProcedureName, setCustomProcedureName] = useState("");
  const [planDraft, setPlanDraft] = useState({ title: "Treatment Plan", procedureName: "", fdiCode: "", quantity: "1", feeRupees: "0", notes: "" });
  const [selectedRadiograph, setSelectedRadiograph] = useState<any>(null);
  const [radiographLabel, setRadiographLabel] = useState("Intraoral RVG");
  const [radiographType, setRadiographType] = useState("RVG");
  const [radiographFdi, setRadiographFdi] = useState("");
  const [radiographSessionId, setRadiographSessionId] = useState("");
  const [comparisonImages, setComparisonImages] = useState<{previous:any[];current:any[]}>({previous:[],current:[]});
  const [noteDraft, setNoteDraft] = useState({ subjective: "", objective: "", assessment: "", planText: "", prescriptionSummary: "" });
  const [appointments, setAppointments] = useState<any[]>([]);
  const [appointmentFilters, setAppointmentFilters] = useState({from:new Date(Date.now()-7*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}),to:new Date(Date.now()+90*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}),status:"all",branchId:"",query:""});
  const appointmentFiltersRef = useRef(appointmentFilters);
  appointmentFiltersRef.current = appointmentFilters;
  const [appointmentView, setAppointmentView] = useState<"list"|"day"|"calendar">("list");
  const [calendarMonth, setCalendarMonth] = useState(new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}).slice(0,7));
  const [appointmentPatients, setAppointmentPatients] = useState<any[]>([]);
  const [appointmentBranches, setAppointmentBranches] = useState<Branch[]>([]);
  const [dentists, setDentists] = useState<any[]>([]);
  const [booking, setBooking] = useState({ patientId: "", branchId: "", dentistUserId: "", startsAt: "", duration: "30", reason: "" });
  const [reschedulingAppointmentId, setReschedulingAppointmentId] = useState("");
  const [appointmentHistoryId, setAppointmentHistoryId] = useState("");
  const [appointmentHistory, setAppointmentHistory] = useState<any[]>([]);
  const [appointmentEditDraft, setAppointmentEditDraft] = useState({branchId:"",dentistUserId:"",startsAt:"",duration:"30",reason:""});
  const [examDate, setExamDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [examTitle, setExamTitle] = useState("Routine Examination");
  const [chartDraft, setChartDraft] = useState({ dentitionType: "ADULT", fdiCode: "11", surfaceCode: "WHOLE", findingCode: "CARIES", lifecycleState: "BASELINE", notes: "" });

  const refreshLocalReport = useCallback(async (from: string, to: string, role: string) => {
    if (!window.pocketDental || !["owner","admin","dentist","accountant"].includes(role)) return;
    setReportBusy(true);
    try { setDashboardReport(await window.pocketDental.getLocalDashboardReport({ from, to })); }
    finally { setReportBusy(false); }
  }, []);
  async function exportLocalReportCsv() {
    if (!window.pocketDental) return;
    setReportBusy(true); setError(""); setNotice("");
    try {
      const result = await window.pocketDental.exportLocalDashboardReportCsv({ from: reportRange.from, to: reportRange.to });
      if (!result.cancelled) setNotice(`Offline report exported: ${result.fileName}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export the offline report."); }
    finally { setReportBusy(false); }
  }
  const refreshTeamMembers = useCallback(async (role?: string) => {
    if (!window.pocketDental || !["owner","admin"].includes(role || "")) { setTeamMembers([]); return; }
    setTeamMembers(await window.pocketDental.listTeamMembers());
  }, []);
  const refreshPatients = useCallback(async () => {
    const api = window.pocketDental;
    if (!api) return;
    const [patientRows, branchRows] = await Promise.all([api.listPatients(), api.listBranches()]);
    setPatients(patientRows);
    setBranches(branchRows);
  }, []);

  const refreshClinicSettings = useCallback(async () => {
    const api = window.pocketDental; if (!api) return;
    const result = await api.getClinicSettings(); setClinicSettings(result); setBranches(result.branches.filter((branch:any)=>Boolean(branch.active)));
    setClinicDraft({name:result.name,address:result.address||"",phone:result.phone||"",email:result.email||"",timezone:result.timezone,currency:result.currency});
  }, []);

  const refreshAppointments = useCallback(async (role = session?.role, filters?: typeof appointmentFilters) => {
    const api = window.pocketDental;
    if (!api) return;
    const rows = await api.listAppointments(filters || appointmentFiltersRef.current);
    setAppointments(rows);
    if (["owner","admin","dentist","receptionist"].includes(role || "")) {
      const [patientsForBooking, branchesForBooking, dentistRows] = await Promise.all([
        api.listAppointmentPatients(), api.listAppointmentBranches(), api.listDentists()
      ]);
      setAppointmentPatients(patientsForBooking); setAppointmentBranches(branchesForBooking); setDentists(dentistRows);
      setBooking(current => ({ ...current, patientId: current.patientId || patientsForBooking[0]?.id || "", branchId: current.branchId || branchesForBooking[0]?.id || "" }));
    }
  }, [session?.role]);

  useEffect(() => {
    let alive = true;
    async function initialize() {
      try {
        if (!window.pocketDental) return;
        const [runtime, auth] = await Promise.all([window.pocketDental.getRuntimeInfo(), window.pocketDental.getAuthState()]);
        if (!alive) return;
        setAvailable(runtime.platform === "win32" && runtime.mode === "desktop-web-shell");
        setHasOwner(auth.hasOwner);
        setSession(auth.session);
        if (auth.session) { await refreshPatients(); await refreshClinicSettings(); await refreshAppointments(auth.session.role); await refreshLocalReport(new Date(Date.now()-29*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}), new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}), auth.session.role); await refreshTeamMembers(auth.session.role); }
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Could not initialize local clinic storage.");
      } finally {
        if (alive) setChecking(false);
      }
    }
    void initialize();
    return () => { alive = false; };
  }, [refreshPatients, refreshClinicSettings, refreshAppointments, refreshLocalReport, refreshTeamMembers]);
  useEffect(() => {
    let alive = true;
    async function loadSyncSummary() {
      if (!session || !["owner", "admin"].includes(session.role)) { setSyncSummary(null); return; }
      setSyncSummaryBusy(true);
      try {
        const summary = await window.pocketDental?.getSyncSummary();
        if (alive && summary) setSyncSummary(summary);
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Could not read the local synchronization queue.");
      } finally {
        if (alive) setSyncSummaryBusy(false);
      }
    }
    void loadSyncSummary();
    return () => { alive = false; };
  }, [session?.role]);

  async function refreshSyncSummary() {
    setSyncSummaryBusy(true);
    try { const summary = await window.pocketDental?.getSyncSummary(); if (summary) setSyncSummary(summary); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not refresh the local synchronization queue."); }
    finally { setSyncSummaryBusy(false); }
  }

  async function createLocalAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.createAppointment({ ...booking, duration: Number(booking.duration), submissionKey: window.crypto.randomUUID() });
      await refreshAppointments(); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Appointment saved to the local clinic schedule.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the appointment."); }
    finally { setBusy(false); }
  }
  async function toggleAppointmentHistory(appointmentId:string) {
    if(appointmentHistoryId===appointmentId){setAppointmentHistoryId("");setAppointmentHistory([]);return;}
    setBusy(true);setError("");
    try { const rows=await window.pocketDental?.getAppointmentHistory(appointmentId);setAppointmentHistory(rows||[]);setAppointmentHistoryId(appointmentId); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not load appointment history.");}finally{setBusy(false);}
  }
  function beginAppointmentReschedule(appointment:any) {
    const startMs=new Date(appointment.startsAt).getTime();
    const duration=Math.round((new Date(appointment.endsAt).getTime()-startMs)/60000);
    const indiaLocal=new Date(startMs+330*60000).toISOString().slice(0,16);
    setReschedulingAppointmentId(appointment.id);
    setAppointmentEditDraft({branchId:appointment.branchId,dentistUserId:appointment.dentistUserId||"",startsAt:indiaLocal,duration:String(duration),reason:appointment.reason||""});
  }
  async function applyAppointmentFilters(event?:FormEvent<HTMLFormElement>) {
    event?.preventDefault();setBusy(true);setError("");
    try { await refreshAppointments(session?.role,appointmentFilters);setNotice("Appointment schedule filters applied."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not load the appointment schedule.");}finally{setBusy(false);}
  }
  function setAppointmentPreset(preset:"today"|"week"|"month"|"all"|"calendar") {
    const today=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
    let from="",to="",view:"list"|"day"|"calendar"="list";
    if(preset==="today"){from=today;to=today;view="day";}
    else if(preset==="week"){
      const shifted=new Date(Date.now()+330*60000);const offset=(shifted.getUTCDay()+6)%7;
      const monday=new Date(shifted.getTime()-offset*86400000).toISOString().slice(0,10);
      from=monday;to=new Date(Date.parse(monday+"T00:00:00Z")+6*86400000).toISOString().slice(0,10);
    } else if(preset==="month" || preset==="calendar"){
      const monthKey=preset==="calendar"?calendarMonth:today.slice(0,7);
      from=monthKey+"-01";const [year,month]=monthKey.split("-").map(Number);
      to=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
      if(preset==="calendar"){view="calendar";setCalendarMonth(monthKey);}
    }
    const next={...appointmentFiltersRef.current,from,to};
    setAppointmentFilters(next);setAppointmentView(view);void refreshAppointments(session?.role,next);
  }

  function navigateCalendarMonth(offset:number) {
    const [year,month]=calendarMonth.split("-").map(Number);
    const nextDate=new Date(Date.UTC(year,month-1+offset,1));
    const nextMonth=nextDate.toISOString().slice(0,7);
    const [nextYear,nextMonthNumber]=nextMonth.split("-").map(Number);
    const next={...appointmentFiltersRef.current,from:nextMonth+"-01",to:new Date(Date.UTC(nextYear,nextMonthNumber,0)).toISOString().slice(0,10)};
    setCalendarMonth(nextMonth);setAppointmentFilters(next);void refreshAppointments(session?.role,next);
  }
  function selectCalendarDay(day:string) {
    const next={...appointmentFiltersRef.current,from:day,to:day};
    setAppointmentFilters(next);setAppointmentView("day");void refreshAppointments(session?.role,next);
  }

  async function saveAppointmentReschedule(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(!reschedulingAppointmentId)return;setBusy(true);setError("");setNotice("");
    try { await window.pocketDental?.rescheduleAppointment({appointmentId:reschedulingAppointmentId,...appointmentEditDraft,duration:Number(appointmentEditDraft.duration)});await refreshAppointments();setReschedulingAppointmentId("");setNotice("Appointment rescheduled. The local schedule and audit trail were updated."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not reschedule appointment.");}finally{setBusy(false);}
  }

  async function changeAppointmentStatus(appointmentId: string, status: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.updateAppointmentStatus({ appointmentId, status });
      await refreshAppointments(); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Appointment status updated locally.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update appointment status."); }
    finally { setBusy(false); }
  }

  const openLocalPatient = useCallback(async (patientId: string) => {
    const api = window.pocketDental;
    if (!api) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const canReadClinical = ["owner", "admin", "dentist", "assistant"].includes(session?.role || "");
      const [detail, notes, sessions, images, plans, invoiceRows, labRows, inventoryRows] = await Promise.all([
        api.getPatient(patientId),
        canReadClinical ? api.listClinicalNotes(patientId) : Promise.resolve([]),
        canReadClinical ? api.listChartSessions(patientId) : Promise.resolve([]),
        canReadClinical ? api.listRadiographs(patientId) : Promise.resolve([]),
        canReadClinical ? api.listTreatmentPlans(patientId) : Promise.resolve([]),
        api.listInvoices(patientId),
        api.listLabOrders(patientId),
        api.listInventoryItems()
      ]);
      const activeSession = sessions[0];
      const findings = activeSession ? await api.listSurfaceItems({ patientId, sessionId: activeSession.id }) : [];
      setSelectedPatientId(patientId); setPatientDetail(detail); setClinicalNotes(notes);
      setChartSessions(sessions); setSurfaceItems(findings); setComparisonSessionId(""); setComparisonItems([]); setComparisonImages({previous:[],current:[]}); setRadiographSessionId(sessions.find((s:any)=>s.status==="OPEN")?.id || ""); setRadiographs(images); setSelectedRadiograph(null); setTreatmentPlans(plans); setInvoices(invoiceRows); setLabOrders(labRows); setInventoryItems(inventoryRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the local patient record.");
    } finally { setBusy(false); }
  }, [session?.role]);
  async function createLocalTreatmentPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const fee = Number(planDraft.feeRupees);
      if (!Number.isFinite(fee) || fee < 0 || fee > 10000000) throw new Error("Enter a valid item fee in rupees.");
      const procedureName = planDraft.procedureName === "Other" ? customProcedureName.trim() : planDraft.procedureName;
      if (!procedureName) throw new Error("Choose a predefined procedure or enter a custom procedure name.");
      await window.pocketDental?.createTreatmentPlan({
        patientId: selectedPatientId, title: planDraft.title, notes: planDraft.notes,
        items: [{ procedureName, fdiCode: planDraft.fdiCode || null, quantity: Number(planDraft.quantity), unitFeePaise: Math.round(fee * 100) }]
      });
      const plans = await window.pocketDental?.listTreatmentPlans(selectedPatientId) || [];
      setTreatmentPlans(plans); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Treatment plan saved locally as a draft estimate.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the treatment plan."); }
    finally { setBusy(false); }
  }
  async function changeTreatmentPlanStatus(planId: string, status: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.updateTreatmentPlanStatus({ patientId: selectedPatientId, planId, status });
      const plans = await window.pocketDental?.listTreatmentPlans(selectedPatientId) || [];
      setTreatmentPlans(plans); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Treatment plan status updated locally.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the treatment plan."); }
    finally { setBusy(false); }
  }

  async function refreshInventory() { setInventoryItems(await window.pocketDental?.listInventoryItems() || []); }
  async function showInventoryMovements(itemId: string) {
    setSelectedInventoryItemId(itemId); setInventoryMovements(await window.pocketDental?.listInventoryMovements(itemId) || []);
  }
  async function createInventoryItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const reorder = Number(inventoryDraft.reorderQuantity);
      if (!Number.isFinite(reorder) || reorder < 0 || reorder > 100000000) throw new Error("Enter a valid reorder threshold.");
      await window.pocketDental?.createInventoryItem({ itemName: inventoryDraft.itemName, category: inventoryDraft.category, unit: inventoryDraft.unit, reorderLevelMilli: Math.round(reorder * 1000) });
      await refreshInventory(); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || ""); setInventoryDraft(v => ({ ...v, itemName: "" }));
      setNotice("Inventory item created in the encrypted local stock ledger.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create inventory item."); }
    finally { setBusy(false); }
  }
  async function moveInventoryStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const quantity = Number(stockDraft.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000000) throw new Error("Enter a valid stock quantity.");
      await window.pocketDental?.moveInventoryStock({ itemId: stockDraft.itemId, movementType: stockDraft.movementType as "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT", quantityMilli: Math.round(quantity * 1000), notes: stockDraft.notes });
      await refreshInventory(); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || ""); setNotice("Stock movement saved with an immutable audit entry.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update stock."); }
    finally { setBusy(false); }
  }
  async function consumeLabStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedPatientId) return; setBusy(true); setError(""); setNotice("");
    try {
      const quantity = Number(consumeDraft.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000000) throw new Error("Enter a valid material quantity.");
      await window.pocketDental?.consumeLabInventory({ patientId: selectedPatientId, orderId: consumeDraft.orderId, itemId: consumeDraft.itemId, quantityMilli: Math.round(quantity * 1000), notes: consumeDraft.notes });
      await refreshInventory(); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || ""); setConsumeDraft({ orderId: "", itemId: "", quantity: "1", notes: "" });
      setNotice("Material consumption linked to the laboratory order and deducted from stock.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not consume laboratory stock."); }
    finally { setBusy(false); }
  }

  async function createLocalLabOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const fee = Number(labDraft.feeRupees);
      if (!Number.isFinite(fee) || fee < 0 || fee > 1000000000) throw new Error("Enter a valid laboratory fee in rupees.");
      const workType = [...selectedLabWorkTypes.filter(x=>x!=="Other"), ...(selectedLabWorkTypes.includes("Other") && customLabWorkType.trim() ? [customLabWorkType.trim()] : [])].join(" + ");
      if (!workType) throw new Error("Select at least one laboratory work type.");
      const restorationMaterial = labMaterialPreset === "Other" ? customLabMaterial.trim() : labMaterialPreset;
      if (!restorationMaterial) throw new Error("Choose or enter the restoration material.");
      await window.pocketDental?.createLabOrder({
        patientId: selectedPatientId, workType, restorationMaterial,
        shade: labDraft.shade, fdiCode: labDraft.fdiCode || null, labName: labDraft.labName,
        technicianName: labDraft.technicianName, dueDate: labDraft.dueDate,
        feePaise: Math.round(fee * 100), instructions: labDraft.instructions,
        treatmentPlanId: labDraft.treatmentPlanId || null
      });
      setLabOrders(await window.pocketDental?.listLabOrders(selectedPatientId) || []); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Laboratory order saved in the local clinic database.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create laboratory order."); }
    finally { setBusy(false); }
  }
  async function changeLabOrderStatus(orderId: string, status: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.updateLabOrderStatus({ patientId: selectedPatientId, orderId, status });
      setLabOrders(await window.pocketDental?.listLabOrders(selectedPatientId) || []); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Laboratory order status and history updated locally.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update laboratory order."); }
    finally { setBusy(false); }
  }

  async function createLocalInvoice(planId: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.createInvoice({ patientId: selectedPatientId, treatmentPlanId: planId });
      setInvoices(await window.pocketDental?.listInvoices(selectedPatientId) || []); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Draft invoice created locally from the treatment plan.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create invoice."); }
    finally { setBusy(false); }
  }
  async function issueLocalInvoice(invoiceId: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.issueInvoice({ patientId: selectedPatientId, invoiceId });
      setInvoices(await window.pocketDental?.listInvoices(selectedPatientId) || []); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setNotice("Invoice issued and recorded locally.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not issue invoice."); }
    finally { setBusy(false); }
  }
  async function recordLocalPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId || !paymentDraft.invoiceId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const amount = Number(paymentDraft.amountRupees);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) throw new Error("Enter a valid payment amount.");
      await window.pocketDental?.recordInvoicePayment({ patientId: selectedPatientId, invoiceId: paymentDraft.invoiceId, amountPaise: Math.round(amount * 100), paymentMethod: paymentDraft.paymentMethod, reference: paymentDraft.reference });
      setInvoices(await window.pocketDental?.listInvoices(selectedPatientId) || []); await refreshLocalReport(reportRange.from, reportRange.to, session?.role || "");
      setPaymentDraft(v => ({ ...v, amountRupees: "", reference: "" }));
      setNotice("Payment received and added to the immutable local payment ledger.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record payment."); }
    finally { setBusy(false); }
  }

  async function importLocalRadiograph(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await window.pocketDental?.importRadiograph({ patientId: selectedPatientId, imageType: radiographType, label: radiographLabel, fdiCode: radiographFdi, chartSessionId: radiographSessionId || undefined });
      if (result?.cancelled) return;
      const rows = await window.pocketDental?.listRadiographs(selectedPatientId) || [];
      setRadiographs(rows); setSelectedRadiograph(null);
      setNotice("Dental image encrypted and saved in the local clinic database.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not import the dental image."); }
    finally { setBusy(false); }
  }
  async function openLocalRadiograph(radiographId: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError("");
    try {
      const image = await window.pocketDental?.getRadiograph({ patientId: selectedPatientId, radiographId });
      setSelectedRadiograph(image || null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not open the dental image."); }
    finally { setBusy(false); }
  }

  async function loadComparisonSession(sessionId: string) {
    setComparisonSessionId(sessionId);
    setComparisonItems([]);
    if (!sessionId || !selectedPatientId) return;
    setComparisonBusy(true); setError("");
    try {
      const [rows, allImages] = await Promise.all([
        window.pocketDental?.listSurfaceItems({ patientId: selectedPatientId, sessionId }) || [],
        window.pocketDental?.listRadiographs(selectedPatientId) || []
      ]);
      const currentSessionId = chartSessions[0]?.id;
      const previousImages = allImages.filter((image:any)=>image.chartSessionId===sessionId);
      const currentImages = allImages.filter((image:any)=>image.chartSessionId===currentSessionId);
      const [previousFull,currentFull] = await Promise.all([
        Promise.all(previousImages.map((image:any)=>window.pocketDental!.getRadiograph({patientId:selectedPatientId,radiographId:image.id}))),
        Promise.all(currentImages.map((image:any)=>window.pocketDental!.getRadiograph({patientId:selectedPatientId,radiographId:image.id})))
      ]);
      setComparisonItems(rows);
      setComparisonImages({previous:previousFull,current:currentFull});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the earlier examination for comparison.");
      setComparisonSessionId("");
    } finally { setComparisonBusy(false); }
  }

  async function signLocalExam(sessionId: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await window.pocketDental?.signChartSession({ patientId: selectedPatientId, sessionId });
      if (result?.cancelled) return;
      const sessions = await window.pocketDental?.listChartSessions(selectedPatientId) || [];
      setChartSessions(sessions);
      setNotice("FDI examination signed and locked.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign the FDI examination."); }
    finally { setBusy(false); }
  }
  async function copyForwardExam(sourceSessionId: string) {
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await window.pocketDental?.createChartSession({ patientId: selectedPatientId, examinationDate: examDate, title: examTitle, copyFromSessionId: sourceSessionId });
      const sessions = await window.pocketDental?.listChartSessions(selectedPatientId) || [];
      const findings = created ? await window.pocketDental?.listSurfaceItems({ patientId: selectedPatientId, sessionId: created.id }) || [] : [];
      setChartSessions(sessions); setSurfaceItems(findings);
      setNotice("Previous FDI findings copied into a new open examination. Review every finding before signing.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not copy the examination forward."); }
    finally { setBusy(false); }
  }

  async function createLocalExam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.createChartSession({ patientId: selectedPatientId, examinationDate: examDate, title: examTitle });
      const sessions = await window.pocketDental?.listChartSessions(selectedPatientId) || [];
      const active = sessions[0];
      const findings = active ? await window.pocketDental?.listSurfaceItems({ patientId: selectedPatientId, sessionId: active.id }) || [] : [];
      setChartSessions(sessions); setSurfaceItems(findings);
      setNotice("New local FDI examination created.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the FDI examination."); }
    finally { setBusy(false); }
  }
  async function saveLocalFinding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId || !chartSessions[0] || chartSessions[0].status !== "OPEN") return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.saveSurfaceItem({ patientId: selectedPatientId, sessionId: chartSessions[0].id, ...chartDraft });
      const findings = await window.pocketDental?.listSurfaceItems({ patientId: selectedPatientId, sessionId: chartSessions[0].id }) || [];
      setSurfaceItems(findings);
      setNotice("FDI finding saved to the open local examination.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the FDI finding."); }
    finally { setBusy(false); }
  }

  async function saveLocalClinicalNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatientId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.addClinicalNote({ patientId: selectedPatientId, ...noteDraft });
      const notes = await window.pocketDental?.listClinicalNotes(selectedPatientId);
      setClinicalNotes(notes || []);
      setNoteDraft({ subjective: "", objective: "", assessment: "", planText: "", prescriptionSummary: "" });
      setNotice("Clinical note saved locally as an unsigned entry.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the clinical note."); }
    finally { setBusy(false); }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const api = window.pocketDental;
      if (!api) throw new Error("The POCKETDENTAL PRO Windows runtime is not available.");
      const next = hasOwner
        ? await api.login({ username, password })
        : await api.bootstrapOwner({ username, fullName, clinicName, password });
      setSession(next); setHasOwner(true); setPassword("");
      await refreshPatients();
      await refreshAppointments(next.role);
      await refreshTeamMembers(next.role);
      await refreshLocalReport(new Date(Date.now()-29*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}), new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}), next.role);
      setNotice("Signed in to the encrypted local clinic workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Local sign-in failed.");
    } finally { setBusy(false); }
  }

  async function createLocalTeamMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.createTeamMember(teamDraft);
      await refreshTeamMembers(session?.role);
      setTeamDraft({ username:"",fullName:"",role:"dentist",password:"" });
      setNotice("Team member created with a local password account.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the team member."); }
    finally { setBusy(false); }
  }
  async function changeLocalTeamRole(memberId: string, role: string) {
    setBusy(true); setError(""); setNotice("");
    try { await window.pocketDental?.updateTeamMemberRole({memberId,role}); await refreshTeamMembers(session?.role); setNotice("Team member role updated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update team role."); }
    finally { setBusy(false); }
  }
  async function toggleLocalTeamMember(memberId: string, active: boolean) {
    setBusy(true); setError(""); setNotice("");
    try { await window.pocketDental?.setTeamMemberActive({memberId,active}); await refreshTeamMembers(session?.role); setNotice(active?"Team member reactivated.":"Team member deactivated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update team access."); }
    finally { setBusy(false); }
  }
  async function resetLocalTeamPassword(memberId: string) {
    const password = teamResetPasswords[memberId] || "";
    setBusy(true); setError(""); setNotice("");
    try {
      await window.pocketDental?.resetTeamMemberPassword({memberId,password});
      setTeamResetPasswords(v=>({...v,[memberId]:""}));
      setNotice("Team member password reset. Share the new password securely with that person.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not reset the team member password."); }
    finally { setBusy(false); }
  }

  async function exportLocalPatients() {
    setBusy(true);setError("");setNotice("");setPatientTransferStatus("");
    try { if(patientTransferPassphrase.length<12)throw new Error("Use a patient export passphrase of at least 12 characters.");const result=await window.pocketDental?.exportPatients({passphrase:patientTransferPassphrase});if(!result||result.cancelled){setPatientTransferStatus("Patient export cancelled.");return;}setPatientTransferStatus("Encrypted patient export saved: "+result.fileName+" · "+result.count+" patient records.");setNotice("Patient data was exported in an encrypted file. Keep its passphrase separately."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not export patient records.");}finally{setBusy(false);}
  }
  async function importLocalPatients() {
    if(!window.confirm("Import an encrypted patient file? The entire import is atomic: if a duplicate or invalid record is found, no imported records are added. Existing records are not overwritten."))return;
    setBusy(true);setError("");setNotice("");setPatientTransferStatus("");
    try { if(patientTransferPassphrase.length<12)throw new Error("Enter the patient export passphrase (minimum 12 characters).");const result=await window.pocketDental?.importPatients({passphrase:patientTransferPassphrase});if(!result||result.cancelled){setPatientTransferStatus("Patient import cancelled.");return;}await refreshPatients();await refreshLocalReport(reportRange.from,reportRange.to,session?.role||"");setPatientTransferStatus("Imported "+result.importedCount+" patient records. New local patient IDs were assigned.");setNotice("Encrypted patient import completed and audited locally."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not import patient records.");}finally{setBusy(false);}
  }

  async function createEncryptedBackup() {
    setBusy(true); setError(""); setNotice(""); setBackupStatus("");
    try {
      if (backupPassphrase.length < 12) throw new Error("Backup passphrase must be at least 12 characters.");
      const result = await window.pocketDental?.createBackup({passphrase:backupPassphrase});
      if (!result || result.cancelled) { setBackupStatus("Backup cancelled."); return; }
      setBackupStatus("Encrypted backup created: "+result.folderName+" · schema "+(result.schemaVersion||"unknown"));
      setNotice("Encrypted clinic backup created. Keep the recovery passphrase in a separate safe place.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create encrypted backup."); }
    finally { setBusy(false); }
  }
  async function verifyEncryptedBackup() {
    setBusy(true); setError(""); setNotice(""); setBackupStatus("");
    try {
      if (backupPassphrase.length < 12) throw new Error("Enter the backup recovery passphrase (minimum 12 characters).");
      const result = await window.pocketDental?.verifyBackup({passphrase:backupPassphrase});
      if (!result || result.cancelled) { setBackupStatus("Backup verification cancelled."); return; }
      setBackupStatus("Backup verified · integrity "+result.integrity+" · schema "+result.schemaVersion+" · created "+result.createdAt);
      setNotice("Backup integrity and recovery-key verification succeeded.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Backup verification failed."); }
    finally { setBusy(false); }
  }
  async function restoreEncryptedBackup() {
    setBusy(true); setError(""); setNotice(""); setBackupStatus("");
    try {
      if (backupPassphrase.length < 12) throw new Error("Enter the backup recovery passphrase (minimum 12 characters).");
      const result = await window.pocketDental?.restoreBackup({passphrase:backupPassphrase});
      if (!result || result.cancelled) { setBackupStatus("Restore cancelled. The current clinic data was not replaced."); return; }
      if (result.restarting) setBackupStatus("Restore accepted. A safety backup was created; the application is restarting.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Backup restore failed."); }
    finally { setBusy(false); }
  }

  async function saveClinicSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { const updated = await window.pocketDental?.updateClinicSettings(clinicDraft); if (!updated) throw new Error("Clinic settings are unavailable."); setClinicSettings(updated); setSession(current=>current?({...current,clinicName:updated.name}):current); await refreshClinicSettings(); setNotice("Clinic profile and regional settings saved locally."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not save clinic settings.");} finally{setBusy(false);}
  }
  async function addLocalBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { const rows=await window.pocketDental?.createBranch({name:newBranchName}); if(rows)setBranches(rows); setNewBranchName(""); await refreshPatients(); await refreshAppointments(); setNotice("New clinic branch created locally."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not create branch.");} finally{setBusy(false);}
  }
  async function renameLocalBranch(branch: Branch) {
    const name=window.prompt("Enter the new branch name:",branch.name); if(name===null)return; setBusy(true); setError(""); setNotice("");
    try { const rows=await window.pocketDental?.renameBranch({branchId:branch.id,name}); if(rows)setBranches(rows); await refreshPatients(); await refreshAppointments(); setNotice("Branch name updated locally."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not rename branch.");} finally{setBusy(false);}
  }
  async function toggleLocalBranch(branch: any) {
    setBusy(true); setError(""); setNotice("");
    try { const rows=await window.pocketDental?.setBranchActive({branchId:branch.id,active:!Boolean(branch.active)}); if(rows)setBranches(rows); await refreshPatients(); await refreshAppointments(); setNotice(branch.active?"Branch deactivated. Existing records are retained.":"Branch reactivated."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not update branch status.");} finally{setBusy(false);}
  }

  async function searchLocalPatients(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try { const rows=await window.pocketDental?.searchPatients({query:patientSearch,branchId:patientSearchBranch,includeArchived:includeArchivedPatients,limit:500}); if(rows)setPatients(rows as Patient[]); }
    catch(cause){setError(cause instanceof Error?cause.message:"Patient search failed.");} finally{setBusy(false);}
  }
  async function savePatientEdits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!selectedPatientId)return; setBusy(true);setError("");setNotice("");
    try { await window.pocketDental?.updatePatient({patientId:selectedPatientId,...patientEditDraft,medicalAlerts:patientEditDraft.medicalAlerts.split(",").map(x=>x.trim()).filter(Boolean),dateOfBirth:patientEditDraft.dateOfBirth||undefined}); await refreshPatients(); await openLocalPatient(selectedPatientId); setShowPatientEdit(false); setNotice("Patient details updated and audited in the local database."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not update patient details.");} finally{setBusy(false);}
  }
  async function archiveLocalPatient(patientId:string) {
    if(!window.confirm("Archive this patient record? Clinical, billing and audit history will be retained. This cannot be undone from this screen."))return;
    setBusy(true);setError("");setNotice("");
    try { await window.pocketDental?.archivePatient(patientId); await refreshPatients(); setSelectedPatientId("");setPatientDetail(null);setShowPatientEdit(false);setNotice("Patient archived. Their historical records have been retained."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Could not archive patient.");} finally{setBusy(false);}
  }

  async function submitPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const api = window.pocketDental;
      if (!api) throw new Error("The local desktop bridge is unavailable.");
      await api.registerPatient({
        fullName: patientName, phone, gender, branchId,
        dateOfBirth: dateOfBirth || undefined, address: patientAddress, emergencyContact, phoneRelationLabel, whatsappOptOut,
        medicalAlerts: medicalAlerts.split(",").map(value => value.trim()).filter(Boolean)
      });
      setPatientName(""); setPhone(""); setDateOfBirth(""); setMedicalAlerts(""); setPatientAddress(""); setEmergencyContact(""); setPhoneRelationLabel("Self"); setWhatsappOptOut(false);
      await refreshPatients();
      setNotice("Patient saved to this computer's encrypted clinic database.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Patient registration failed.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setError("");
    try { await window.pocketDental?.logout(); setSession(null); setPatients([]); setTeamMembers([]); setDashboardReport(null); setNotice("Signed out."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); }
    finally { setBusy(false); }
  }

  return <main style={{minHeight:"100vh",background:"#F5F7FA",color:"#0B1F44",padding:"32px 18px",fontFamily:"Arial,sans-serif"}}>
    <div style={{maxWidth:1080,margin:"0 auto"}}>
      <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap",marginBottom:28}}>
        <div><p style={{margin:0,color:"#007BFF",fontWeight:700,letterSpacing:2,fontSize:12}}>SVANAM SOFTS</p><h1 style={{margin:"6px 0",fontSize:30}}>POCKETDENTAL PRO</h1><p style={{margin:0,color:"#52627A"}}>Windows offline workspace · Local encrypted storage</p></div>
        {session && <div style={{display:"flex",gap:8,alignItems:"center"}}><button type="button" onClick={()=>setHelpOpen(true)} style={buttonSecondary}>Help & walkthrough</button><button onClick={signOut} disabled={busy} style={buttonSecondary}>Sign out</button></div>}
      </header>
      {helpOpen && <div role="presentation" onClick={()=>setHelpOpen(false)} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(11,31,68,.48)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
        <section role="dialog" aria-modal="true" aria-labelledby="desktop-help-title" onClick={e=>e.stopPropagation()} style={{width:"min(900px,100%)",maxHeight:"88vh",overflow:"auto",background:"#FFFFFF",borderRadius:16,padding:20,boxShadow:"0 24px 80px rgba(11,31,68,.28)"}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div><p style={{margin:0,fontSize:11,fontWeight:700,letterSpacing:1.5,color:"#007BFF"}}>SVANAM SOFTS · PRODUCT GUIDE</p><h2 id="desktop-help-title" style={{margin:"5px 0 0"}}>POCKETDENTAL PRO help & walkthrough</h2></div><button type="button" onClick={()=>setHelpOpen(false)} style={buttonSecondary}>Close</button></div>
          <p style={{fontSize:13,color:"#52627A",lineHeight:1.6}}>Contextual guidance adapted from the Product Guidance & Module Walkthrough PDF (v1.0). This Windows edition stores clinic records locally; where the cloud/PWA guide differs, follow the instructions shown in this offline workspace.</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:7,margin:"14px 0"}}>
            {[[ "daily","Daily workflow"],["patients","Patients"],["appointments","Appointments"],["clinical","Clinical notes & FDI"],["rvg","RVG & X-rays"],["treatments","Treatment plans"],["laboratory","Laboratory"],["billing","Billing & payments"],["inventory","Inventory"],["reports","Reports"],["team","Team & access"],["settings","Clinic settings & backup"]].map(([id,label])=><button key={id} type="button" onClick={()=>setHelpTopic(id)} aria-pressed={helpTopic===id} style={{...buttonSecondary,textAlign:"left",borderColor:helpTopic===id?"#007BFF":"#D9E3F0",background:helpTopic===id?"#EFF6FF":"#FFFFFF"}}>{label}</button>)}
          </div>
          <div style={{padding:16,borderRadius:12,background:"#F8FAFC",border:"1px solid #E2E8F0",lineHeight:1.65,fontSize:14}}>
            {helpTopic==="daily" && <><h3 style={{marginTop:0}}>Recommended daily sequence</h3><ol><li>Confirm clinic profile, active branch and staff access.</li><li>Search for the patient before registering; avoid duplicate records.</li><li>Book the visit against the correct patient, branch and dentist.</li><li>Document the visit in that patient's clinical record.</li><li>Create a dated FDI examination and record verified tooth/surface findings.</li><li>Prepare treatment and laboratory plans; issue invoices and record only payments actually received.</li><li>Update appointment/lab status, review stock and check reports.</li></ol><b>Core rule:</b> enter information once in the correct clinic and patient record. Never invent clinical findings or payment entries.</>}
            {helpTopic==="patients" && <><h3 style={{marginTop:0}}>Patient registration & records</h3><ol><li>Search by name, mobile or patient code first.</li><li>Confirm full name, phone and gender with the patient.</li><li>Enter DOB, branch, address, emergency contact and medical alerts only when verified.</li><li>Open the saved patient record for clinical notes, charts, images, plans and billing.</li><li>Archive rather than deleting a record; historical clinical and audit information is retained.</li></ol></>}
            {helpTopic==="appointments" && <><h3 style={{marginTop:0}}>Appointments</h3><ol><li>Choose the correct patient and branch.</li><li>Select a dentist when assignment is known.</li><li>Enter the confirmed local date/time and visit duration.</li><li>Use filters and Today / Week / Month views to find visits.</li><li>Update status only when the patient actually arrives, completes or misses the visit. Reschedules are audited.</li></ol></>}
            {helpTopic==="clinical" && <><h3 style={{marginTop:0}}>Clinical notes & FDI chart</h3><ol><li>Open the correct patient and create a dated examination.</li><li>Choose Adult or Primary dentition; select a tooth and surface on the odontogram or in the form.</li><li>Choose the finding and lifecycle state; add concise clinical notes.</li><li>Review every entry before signing. Signing locks the examination; use Copy forward for a later visit.</li><li>Do not interpret a finding absent from a later chart as clinically resolved.</li></ol></>}
            {helpTopic==="rvg" && <><h3 style={{marginTop:0}}>RVG & dental images</h3><ol><li>Choose RVG, OPG, CBCT, intraoral photo or Other.</li><li>Choose an open examination only when the image belongs to that visit; leave it unassigned if uncertain.</li><li>Tag the FDI tooth when applicable and give the image a useful label.</li><li>Import genuine JPEG, PNG or WebP images up to 20 MB.</li><li>Images are encrypted locally. The comparison view shows only images explicitly linked to the selected examinations.</li></ol></>}
            {helpTopic==="treatments" && <><h3 style={{marginTop:0}}>Treatment plans</h3><ol><li>Choose a predefined procedure or enter a custom procedure.</li><li>Set the relevant FDI tooth, quantity and unit estimate.</li><li>Review the total before saving the draft plan.</li><li>Activate only after discussing the plan with the patient; mark completed only when the work is done.</li><li>Create an invoice from the appropriate active/completed plan.</li></ol></>}
            {helpTopic==="laboratory" && <><h3 style={{marginTop:0}}>Laboratory orders</h3><ol><li>Select one or more work types in the multi-select list (hold Ctrl on Windows to choose several).</li><li>Choose the restoration material or enter a custom material.</li><li>Confirm FDI tooth, shade, lab, technician, due date and quoted fee.</li><li>Write clear instructions and link the treatment plan when appropriate.</li><li>Update order status at each actual handoff; record material consumption against the order.</li></ol><b>Before dispatch:</b> verify patient, tooth, shade, design and attachments.</>}
            {helpTopic==="billing" && <><h3 style={{marginTop:0}}>Billing & payments</h3><ol><li>Create a draft invoice from the correct treatment plan.</li><li>Review patient, line items and amount before issuing.</li><li>Record payment only after funds are received; choose the actual method and add a reference when available.</li><li>Check outstanding balance and payment history. Entries are retained in the local ledger.</li></ol></>}
            {helpTopic==="inventory" && <><h3 style={{marginTop:0}}>Inventory</h3><ol><li>Create an item with a consistent name, category, unit and reorder threshold.</li><li>Record purchases as stock-in.</li><li>Record usage as stock-out; use adjustments only with a clear reason.</li><li>Link laboratory material consumption to the correct order.</li><li>Review low-stock alerts before reordering. The app blocks stock balances below zero.</li></ol></>}
            {helpTopic==="reports" && <><h3 style={{marginTop:0}}>Reports</h3><ol><li>Select the date range in India local time.</li><li>Review patient, appointment, treatment, laboratory, billing and stock summaries.</li><li>Use CSV export when a working file is needed.</li><li>Keep exported reports secure; they may contain confidential clinic information.</li></ol></>}
            {helpTopic==="team" && <><h3 style={{marginTop:0}}>Team & access</h3><ol><li>Create an individual local account for each staff member.</li><li>Assign only the role needed for their duties.</li><li>Review access when responsibilities change and deactivate access when employment ends.</li><li>Never share passwords or use another staff member's account.</li></ol></>}
            {helpTopic==="settings" && <><h3 style={{marginTop:0}}>Clinic settings, backup & recovery</h3><ol><li>Set the clinic name, contact details, timezone and currency.</li><li>Keep branch names consistent across patient and appointment records.</li><li>Create an encrypted backup regularly and store its passphrase separately.</li><li>Verify a backup before relying on it for recovery.</li><li>Keep backups in a secure location separate from the computer.</li></ol></>}
          </div>
          <p style={{fontSize:11,color:"#64748B",marginBottom:0}}>Training guidance only. Follow clinic policy, role permissions and the treating dentist's clinical judgment. Protect patient confidentiality.</p>
        </section>
      </div>}
      {session && <nav aria-label="Clinic modules" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:10,marginBottom:22}}>
        {[
          ["/patients","Patients"],["/appointments","Appointments"],["/clinical-records","Clinical records"],["/treatment-plans","Treatment plans"],["/billing","Billing & payments"],["/laboratory","Laboratory"],["/inventory","Inventory"],["/reports","Reports"],["/team","Team & access"],["/settings","Clinic settings"]
        ].map(([href,label])=><a key={href} href={href} style={{display:"block",padding:"13px 15px",border:"1px solid #D9E3F0",borderRadius:12,background:"#FFFFFF",color:"#0B1F44",fontWeight:700,textDecoration:"none",boxShadow:"0 2px 8px rgba(11,31,68,.04)"}}>{label} <span aria-hidden="true" style={{color:"#007BFF"}}>→</span></a>)}
      </nav>}
      {session && ["owner","admin"].includes(session.role) && <Panel>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
          <div><h2 style={{marginTop:0,marginBottom:4}}>Offline synchronization queue</h2><p style={{margin:0,color:"#64748B",fontSize:13}}>Local changes are safely queued on this computer. Cloud sync transport is not connected yet.</p></div>
          <button type="button" onClick={()=>void refreshSyncSummary()} disabled={syncSummaryBusy} style={buttonSecondary}>{syncSummaryBusy?"Checking…":"Refresh queue"}</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(115px,1fr))",gap:10,marginTop:14}}>
          <ReportMetric label="Total events" value={syncSummary?.total ?? "—"}/>
          <ReportMetric label="Pending" value={syncSummary?.byStatus?.PENDING ?? 0}/>
          <ReportMetric label="Retry" value={syncSummary?.byStatus?.RETRY ?? 0}/>
          <ReportMetric label="In progress" value={syncSummary?.byStatus?.IN_FLIGHT ?? 0}/>
          <ReportMetric label="Conflicts" value={syncSummary?.byStatus?.CONFLICT ?? 0}/>
          <ReportMetric label="Acknowledged" value={syncSummary?.byStatus?.SYNCED ?? 0}/>
        </div>
        <p style={{...muted,marginBottom:0}}>“Acknowledged” means a verified server receipt was previously recorded. This screen does not start a network transfer or mark events as synchronized.</p>
      </Panel>}
      {checking ? <Panel>Checking the Windows desktop runtime…</Panel> : !available ? <Panel><h2>Windows desktop runtime required</h2><p>This workspace is available inside the POCKETDENTAL PRO Windows application. The normal web/PWA version is unchanged.</p></Panel> : !session ? <Panel>
        <h2>{hasOwner ? "Sign in to your clinic" : "Set up your clinic"}</h2>
        <p>{hasOwner ? "Use your local desktop username and password. No Google or internet sign-in is required." : "Create the first local owner account. This clinic is stored on this computer."}</p>
        <form onSubmit={submitAuth} style={formGrid}>
          {!hasOwner && <><Field label="Owner full name"><input required minLength={2} maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)} style={fieldStyle}/></Field><Field label="Clinic name"><input required minLength={2} maxLength={120} value={clinicName} onChange={e=>setClinicName(e.target.value)} style={fieldStyle}/></Field></>}
          <Field label="Username"><input required minLength={3} maxLength={64} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} style={fieldStyle}/></Field>
          <Field label="Password (minimum 12 characters)"><input required minLength={12} maxLength={128} type="password" autoComplete={hasOwner?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} style={fieldStyle}/></Field>
          <button disabled={busy} style={buttonPrimary}>{busy ? "Please wait…" : hasOwner ? "Sign in locally" : "Create local clinic"}</button>
        </form>
        {hasOwner && <div style={{marginTop:22,paddingTop:16,borderTop:"1px solid #E2E8F0"}}>
          <h3 style={{margin:"0 0 6px",fontSize:16}}>Testing reset</h3>
          <p style={muted}>Start a new test clinic if the current local login is no longer usable. This permanently deletes all Windows test data and creates no backup. Your cloud/PWA clinic is not affected.</p>
          <button type="button" disabled={busy} style={buttonSecondary} onClick={async()=>{setBusy(true);setError("");try{await (window.pocketDental as any)?.resetLocalClinic();}catch(cause){setError(cause instanceof Error?cause.message:"Could not reset the local test clinic.");setBusy(false);}}}>Reset local test clinic</button>
        </div>}
      </Panel> : <>
        <Panel>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><h2 style={{marginTop:0}}>{session.clinicName}</h2><p style={{marginBottom:0,color:"#52627A"}}>Welcome, {session.fullName} · {session.role}</p></div><span style={localTag}>LOCAL DATABASE MODE</span></div>
        </Panel>
        {["owner","admin"].includes(session.role) && <Panel>
          <h2 style={{marginTop:0}}>Clinic settings and branches</h2>
          <p style={muted}>Clinic identity, contact details, local timezone and branch records are stored in the encrypted Windows database. Only the owner can change clinic identity.</p>
          <form onSubmit={saveClinicSettings} style={formGrid}>
            <Field label="Clinic name"><input required minLength={2} maxLength={120} disabled={session.role!=="owner"} value={clinicDraft.name} onChange={e=>setClinicDraft(v=>({...v,name:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Clinic phone"><input maxLength={30} disabled={session.role!=="owner"} value={clinicDraft.phone} onChange={e=>setClinicDraft(v=>({...v,phone:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Email"><input type="email" maxLength={254} disabled={session.role!=="owner"} value={clinicDraft.email} onChange={e=>setClinicDraft(v=>({...v,email:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Address"><input maxLength={500} disabled={session.role!=="owner"} value={clinicDraft.address} onChange={e=>setClinicDraft(v=>({...v,address:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Timezone"><select disabled={session.role!=="owner"} value={clinicDraft.timezone} onChange={e=>setClinicDraft(v=>({...v,timezone:e.target.value}))} style={fieldStyle}><option value="Asia/Kolkata">India (Asia/Kolkata)</option></select></Field>
            <Field label="Currency"><select disabled value={clinicDraft.currency} style={fieldStyle}><option value="INR">Indian Rupee (INR)</option></select></Field>
            {session.role==="owner" && <button disabled={busy} style={buttonPrimary}>Save clinic profile</button>}
          </form>
          <h3>Branch management</h3>
          <form onSubmit={addLocalBranch} style={{...formGrid,marginBottom:12}}><Field label="New branch name"><input required minLength={2} maxLength={120} value={newBranchName} onChange={e=>setNewBranchName(e.target.value)} style={fieldStyle}/></Field><button disabled={busy} style={buttonPrimary}>Add branch</button></form>
          {(clinicSettings?.branches||branches).map((branch:any)=><div key={branch.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",padding:"10px 0",borderTop:"1px solid #E2E8F0"}}><div><strong>{branch.name}</strong><div style={muted}>{branch.active?"Active":"Inactive"}</div></div><div style={{display:"flex",gap:8}}><button type="button" disabled={busy} onClick={()=>void renameLocalBranch(branch)} style={buttonSecondary}>Rename</button><button type="button" disabled={busy} onClick={()=>void toggleLocalBranch(branch)} style={buttonSecondary}>{branch.active?"Deactivate":"Reactivate"}</button></div></div>)}
          <p style={muted}>A clinic must retain one active branch. A branch with active patients or scheduled appointments cannot be deactivated; move or reschedule those records first. Branch history is retained.</p>
        </Panel>}
        {["owner","admin","dentist","accountant"].includes(session.role) && <Panel>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
            <div><h2 style={{marginTop:0,marginBottom:4}}>Offline clinic dashboard and reports</h2><p style={{margin:0,color:"#64748B",fontSize:13}}>Summary calculated from this clinic's encrypted local records</p></div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" disabled={reportBusy} onClick={()=>void refreshLocalReport(reportRange.from,reportRange.to,session.role)} style={buttonSecondary}>{reportBusy?"Updating…":"Refresh reports"}</button><button type="button" disabled={reportBusy || !dashboardReport} onClick={()=>void exportLocalReportCsv()} style={buttonPrimary}>Export CSV</button></div>
          </div>
          <div style={{...formGrid,marginTop:14}}>
            <Field label="From date"><input type="date" value={reportRange.from} max={reportRange.to} onChange={e=>setReportRange(v=>({...v,from:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="To date"><input type="date" value={reportRange.to} min={reportRange.from} onChange={e=>setReportRange(v=>({...v,to:e.target.value}))} style={fieldStyle}/></Field>
            <button type="button" disabled={reportBusy || !reportRange.from || !reportRange.to} onClick={()=>void refreshLocalReport(reportRange.from,reportRange.to,session.role)} style={buttonPrimary}>Apply date range</button>
          </div>
          {dashboardReport ? <>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:10,marginTop:18}}>
              <ReportMetric label="Active patients" value={dashboardReport.patients.total}/>
              <ReportMetric label="New patients in range" value={dashboardReport.patients.newInRange}/>
              <ReportMetric label="Invoices issued" value={dashboardReport.invoices.issuedCount}/>
              <ReportMetric label="Billed in range" value={formatINR(dashboardReport.invoices.billedPaise)}/>
              <ReportMetric label="Collected in range" value={formatINR(dashboardReport.collected.totalPaise)}/>
              <ReportMetric label="Outstanding balance" value={formatINR(dashboardReport.invoices.outstandingPaise)}/>
              <ReportMetric label="Low-stock items" value={dashboardReport.inventory.lowStockCount}/>
              <ReportMetric label="Inventory items" value={dashboardReport.inventory.itemCount}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:16,marginTop:18}}>
              <div><h3>Appointments by status</h3>{dashboardReport.appointments.length?dashboardReport.appointments.map((r:any)=><div key={r.status} style={reportRow}><span>{r.status.replaceAll("_"," ")}</span><strong>{r.count}</strong></div>):<p style={muted}>No appointments in this date range.</p>}</div>
              <div><h3>Laboratory orders</h3>{dashboardReport.labOrders.length?dashboardReport.labOrders.map((r:any)=><div key={r.status} style={reportRow}><span>{r.status.replaceAll("_"," ")}</span><strong>{r.count} · {formatINR(r.feePaise)}</strong></div>):<p style={muted}>No lab orders in this date range.</p>}</div>
              <div><h3>Treatment plans</h3>{dashboardReport.treatmentPlans.length?dashboardReport.treatmentPlans.map((r:any)=><div key={r.status} style={reportRow}><span>{r.status}</span><strong>{r.count} · {formatINR(r.totalPaise)}</strong></div>):<p style={muted}>No treatment plans in this date range.</p>}</div>
              <div><h3>Low-stock watch</h3>{dashboardReport.inventory.lowStockItems.length?dashboardReport.inventory.lowStockItems.map((item:any)=><div key={item.itemName} style={reportRow}><span>{item.itemName}</span><strong>{item.currentQuantityMilli/1000} / {item.reorderLevelMilli/1000} {item.unit}</strong></div>):<p style={muted}>No items at or below reorder level.</p>}</div>
            </div>
            <h3>Daily collections</h3>
            {dashboardReport.revenueByDay.length?<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr><th style={tableHead}>Date</th><th style={tableHead}>Payments</th><th style={tableHead}>Collected</th></tr></thead><tbody>{dashboardReport.revenueByDay.map((r:any)=><tr key={r.day}><td style={tableCell}>{r.day}</td><td style={tableCell}>{r.payments}</td><td style={tableCell}>{formatINR(r.amountPaise)}</td></tr>)}</tbody></table></div>:<p style={muted}>No payments received in this date range.</p>}
            <p style={muted}>Outstanding balance includes all currently issued or partially paid invoices, independent of the selected date range. Reports are local summaries, not GST statutory statements.</p>
          </>:<p style={muted}>Reports will appear after local clinic sign-in.</p>}
        </Panel>}
        {["owner","admin"].includes(session.role) && <Panel>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><h2 style={{marginTop:0,marginBottom:4}}>Local team management</h2><p style={{margin:0,color:"#64748B",fontSize:13}}>Staff accounts and roles stored on this computer</p></div><strong>{teamMembers.length} members</strong></div>
          <form onSubmit={createLocalTeamMember} style={{...formGrid,marginTop:16}}>
            <Field label="Full name"><input required minLength={2} maxLength={120} value={teamDraft.fullName} onChange={e=>setTeamDraft(v=>({...v,fullName:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Username"><input required minLength={3} maxLength={64} value={teamDraft.username} onChange={e=>setTeamDraft(v=>({...v,username:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Clinic role"><select value={teamDraft.role} onChange={e=>setTeamDraft(v=>({...v,role:e.target.value}))} style={fieldStyle}>{(session.role==="owner"?["admin","dentist","receptionist","assistant","accountant"]:["dentist","receptionist","assistant","accountant"]).map(role=><option key={role} value={role}>{role}</option>)}</select></Field>
            <Field label="Temporary password (12–128 characters)"><input required minLength={12} maxLength={128} type="password" value={teamDraft.password} onChange={e=>setTeamDraft(v=>({...v,password:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy} style={buttonPrimary}>Create local staff account</button>
          </form>
          {teamMembers.map(member=><div key={member.memberId} style={{padding:"13px 0",borderTop:"1px solid #E2E8F0",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"center"}}>
            <div><strong>{member.fullName}</strong><div style={{fontSize:12,color:"#64748B"}}>{member.username} · {member.active?"Active":"Inactive"}</div></div>
            <div>{member.role==="owner"?<strong>Owner · protected</strong>:session.role==="admin"&&member.role==="admin"?<strong>Administrator · owner managed</strong>:<Field label="Role"><select disabled={busy || member.userId===session.userId || (session.role==="admin"&&member.role==="admin")} value={member.role} onChange={e=>void changeLocalTeamRole(member.memberId,e.target.value)} style={fieldStyle}>{(session.role==="owner"?["admin","dentist","receptionist","assistant","accountant"]:["dentist","receptionist","assistant","accountant"]).map(role=><option key={role}>{role}</option>)}</select></Field>}</div>
            {member.role!=="owner" && member.userId!==session.userId && <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" disabled={busy || (session.role==="admin"&&member.role==="admin")} onClick={()=>void toggleLocalTeamMember(member.memberId,!member.active)} style={buttonSecondary}>{member.active?"Deactivate":"Reactivate"}</button></div>}
            {member.role!=="owner" && member.userId!==session.userId && !(session.role==="admin"&&member.role==="admin") && <div style={{display:"flex",gap:6}}><input type="password" minLength={12} maxLength={128} placeholder="New password" value={teamResetPasswords[member.memberId]||""} onChange={e=>setTeamResetPasswords(v=>({...v,[member.memberId]:e.target.value}))} style={fieldStyle}/><button type="button" disabled={busy || (teamResetPasswords[member.memberId]||"").length<12} onClick={()=>void resetLocalTeamPassword(member.memberId)} style={buttonSecondary}>Reset</button></div>}
          </div>)}
          <p style={muted}>Owner membership is protected. Administrators cannot assign admin privileges, change their own role, or manage another administrator. Staff passwords are salted and hashed locally.</p>
        </Panel>}
        {["owner","admin"].includes(session.role) && <Panel>
          <h2 style={{marginTop:0}}>Encrypted backup and recovery</h2>
          <p style={muted}>Create a portable encrypted backup, verify an existing backup, or restore a clinic. The recovery passphrase is required; restore creates a safety backup and asks for native confirmation before restarting.</p>
          <Field label="Backup recovery passphrase (12–256 characters)"><input type="password" minLength={12} maxLength={256} autoComplete="new-password" value={backupPassphrase} onChange={e=>setBackupPassphrase(e.target.value)} style={fieldStyle}/></Field>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
            <button type="button" disabled={busy || backupPassphrase.length<12} onClick={()=>void createEncryptedBackup()} style={buttonPrimary}>Create encrypted backup</button>
            <button type="button" disabled={busy || backupPassphrase.length<12} onClick={()=>void verifyEncryptedBackup()} style={buttonSecondary}>Verify backup</button>
            {session.role==="owner" && <button type="button" disabled={busy || backupPassphrase.length<12} onClick={()=>void restoreEncryptedBackup()} style={buttonSecondary}>Restore backup</button>}
          </div>
          {backupStatus && <p role="status" style={{fontSize:13,color:"#166534",marginTop:10}}>{backupStatus}</p>}
        </Panel>}
        {["owner","admin"].includes(session.role) && <Panel>
          <h2 style={{marginTop:0}}>Encrypted patient import and export</h2>
          <p style={muted}>Transfer patient demographics between POCKETDENTAL PRO installations using an AES-256-GCM encrypted file. The 12–128 character passphrase is never stored. Clinical notes, images, charts, invoices and other linked history remain in the original clinic backup.</p>
          <Field label="Patient transfer passphrase (12–128 characters)"><input type="password" minLength={12} maxLength={128} autoComplete="new-password" value={patientTransferPassphrase} onChange={e=>setPatientTransferPassphrase(e.target.value)} style={fieldStyle}/></Field>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}><button type="button" disabled={busy||patientTransferPassphrase.length<12} onClick={()=>void exportLocalPatients()} style={buttonPrimary}>Export encrypted patients</button><button type="button" disabled={busy||patientTransferPassphrase.length<12} onClick={()=>void importLocalPatients()} style={buttonSecondary}>Import encrypted patients</button></div>
          {patientTransferStatus && <p role="status" style={{fontSize:13,color:"#166534",marginTop:10}}>{patientTransferStatus}</p>}
        </Panel>}
        <Panel>
          <h2>Register patient</h2>
          <form onSubmit={submitPatient} style={formGrid}>
            <Field label="Full name"><input required minLength={2} maxLength={120} value={patientName} onChange={e=>setPatientName(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Mobile number"><input required inputMode="numeric" maxLength={16} value={phone} onChange={e=>setPhone(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Date of birth"><input type="date" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Gender"><select value={gender} onChange={e=>setGender(e.target.value)} style={fieldStyle}><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></Field>
            <Field label="Branch"><select value={branchId} onChange={e=>setBranchId(e.target.value)} style={fieldStyle}><option value="">Default branch</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
            <Field label="Address"><input maxLength={500} value={patientAddress} onChange={e=>setPatientAddress(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Emergency contact"><input maxLength={120} value={emergencyContact} onChange={e=>setEmergencyContact(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Phone belongs to"><input maxLength={40} value={phoneRelationLabel} onChange={e=>setPhoneRelationLabel(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Medical alerts (comma separated)"><input value={medicalAlerts} onChange={e=>setMedicalAlerts(e.target.value)} style={fieldStyle}/></Field>
            <label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={whatsappOptOut} onChange={e=>setWhatsappOptOut(e.target.checked)}/> Opt out of WhatsApp messages</label>
            <button disabled={busy} style={buttonPrimary}>{busy ? "Saving…" : "Save patient locally"}</button>
          </form>
        </Panel>
        <Panel>
          <h2 style={{marginTop:0}}>Appointments</h2>
          <form onSubmit={applyAppointmentFilters} style={{...formGrid,marginBottom:16,padding:12,background:"#F8FAFC",borderRadius:10}}>
            <Field label="From date (India)"><input type="date" value={appointmentFilters.from} onChange={e=>setAppointmentFilters(v=>({...v,from:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="To date (India)"><input type="date" value={appointmentFilters.to} onChange={e=>setAppointmentFilters(v=>({...v,to:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Status"><select value={appointmentFilters.status} onChange={e=>setAppointmentFilters(v=>({...v,status:e.target.value}))} style={fieldStyle}><option value="all">All statuses</option>{["scheduled","arrived","in_treatment","completed","no_show","cancelled"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></Field>
            <Field label="Branch"><select value={appointmentFilters.branchId} onChange={e=>setAppointmentFilters(v=>({...v,branchId:e.target.value}))} style={fieldStyle}><option value="">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Search patient, ID, mobile, dentist or reason"><input value={appointmentFilters.query} onChange={e=>setAppointmentFilters(v=>({...v,query:e.target.value}))} maxLength={100} placeholder="Name, PD code or phone" style={fieldStyle}/></Field>
            <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"end"}}><button disabled={busy} style={buttonPrimary}>Apply filters</button><button type="button" disabled={busy} onClick={()=>{const today=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});const next={from:today,to:new Date(Date.now()+90*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}),status:"all",branchId:"",query:""};setAppointmentFilters(next);setAppointmentView("list");void refreshAppointments(session.role,next);}} style={buttonSecondary}>Reset</button></div>
          </form>
          <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center",marginBottom:16}}>
            <span style={{fontSize:13,color:"#52627A"}}>Quick schedule:</span>
            <button type="button" onClick={()=>setAppointmentPreset("today")} style={buttonSecondary}>Today</button>
            <button type="button" onClick={()=>setAppointmentPreset("week")} style={buttonSecondary}>This week</button>
            <button type="button" onClick={()=>setAppointmentPreset("month")} style={buttonSecondary}>This month</button>
            <button type="button" onClick={()=>setAppointmentPreset("calendar")} style={buttonSecondary}>Calendar</button>
            <button type="button" onClick={()=>setAppointmentPreset("all")} style={buttonSecondary}>All dates</button>
            <span style={{marginLeft:"auto",fontSize:12,color:"#64748B"}}>{appointments.length} appointment(s) · {appointmentView==="calendar"?"Month calendar":appointmentView==="day"?"Day view":"Schedule list"}</span>
          </div>
          {["owner","admin","dentist","receptionist"].includes(session.role) && <form onSubmit={createLocalAppointment} style={{...formGrid,marginBottom:18}}>
            <Field label="Patient"><select required value={booking.patientId} onChange={e=>setBooking(v=>({...v,patientId:e.target.value}))} style={fieldStyle}><option value="">Select patient</option>{appointmentPatients.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.patientCode}</option>)}</select></Field>
            <Field label="Branch"><select required value={booking.branchId} onChange={e=>setBooking(v=>({...v,branchId:e.target.value}))} style={fieldStyle}><option value="">Select branch</option>{appointmentBranches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Dentist (optional)"><select value={booking.dentistUserId} onChange={e=>setBooking(v=>({...v,dentistUserId:e.target.value}))} style={fieldStyle}><option value="">Unassigned</option>{dentists.map(d=><option key={d.userId} value={d.userId}>{d.fullName}</option>)}</select></Field>
            <Field label="Date and time (India)"><input required type="datetime-local" value={booking.startsAt} onChange={e=>setBooking(v=>({...v,startsAt:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Duration"><select value={booking.duration} onChange={e=>setBooking(v=>({...v,duration:e.target.value}))} style={fieldStyle}>{[15,20,30,45,60,90].map(m=><option key={m} value={m}>{m} minutes</option>)}</select></Field>
            <Field label="Reason"><input maxLength={300} value={booking.reason} onChange={e=>setBooking(v=>({...v,reason:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy || !booking.patientId || !booking.branchId} style={buttonPrimary}>Book appointment locally</button>
          </form>}
          {appointmentView==="calendar" && <div style={{margin:"12px 0 18px",padding:12,border:"1px solid #CBD5E1",borderRadius:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:12}}>
              <button type="button" onClick={()=>navigateCalendarMonth(-1)} style={buttonSecondary}>← Previous</button>
              <strong>{new Date(calendarMonth+"-01T00:00:00Z").toLocaleDateString("en-IN",{timeZone:"UTC",month:"long",year:"numeric"})}</strong>
              <button type="button" onClick={()=>navigateCalendarMonth(1)} style={buttonSecondary}>Next →</button>
            </div>
            {(() => { const [year,month]=calendarMonth.split("-").map(Number);const offset=new Date(Date.UTC(year,month-1,1)).getUTCDay();const count=new Date(Date.UTC(year,month,0)).getUTCDate();return <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:5}}>
              {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><strong key={day} style={{textAlign:"center",fontSize:12,color:"#52627A",padding:"5px 0"}}>{day}</strong>)}
              {Array.from({length:offset},(_,i)=><div key={"blank-"+i}/>)}
              {Array.from({length:count},(_,i)=>{const day=String(i+1).padStart(2,"0");const date=calendarMonth+"-"+day;const entries=appointments.filter(a=>new Date(a.startsAt).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})===date);return <button key={date} type="button" onClick={()=>selectCalendarDay(date)} style={{minWidth:0,minHeight:76,padding:5,border:"1px solid #D8E1EC",borderRadius:8,background:entries.length?"#EAF3FF":"#FFFFFF",textAlign:"left",color:"#0B1F44",cursor:"pointer"}}><strong style={{fontSize:13}}>{i+1}</strong><div style={{fontSize:10,color:"#2563EB",fontWeight:700}}>{entries.length?entries.length+" visit(s)":" "}</div>{entries.slice(0,2).map(entry=><div key={entry.id} style={{fontSize:10,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{new Date(entry.startsAt).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})} {entry.patientName}</div>)}</button>;})}
            </div>;})()}
            <p style={{fontSize:12,color:"#64748B",marginBottom:0}}>Select a date to open that day's appointment list. Appointment counts reflect the current status, branch and search filters.</p>
          </div>}
          {appointments.length ? appointments.map((a,index)=><div key={a.id} style={{padding:"12px 0",borderTop:"1px solid #E2E8F0"}}>
            {(index===0 || new Date(appointments[index-1].startsAt).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})!==new Date(a.startsAt).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})) && <h3 style={{margin:"4px 0 10px",fontSize:14,color:"#0B1F44"}}>{new Date(a.startsAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"numeric",month:"long",year:"numeric"})}</h3>}
            <strong>{new Date(a.startsAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · {a.patientName}</strong>
            <div style={{color:"#52627A",fontSize:13}}>{a.patientCode} · {a.branchName} · {a.dentistName || "Unassigned"} · {a.status.replaceAll("_"," ")}</div>
            {a.reason && <div>{a.reason}</div>}
            <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}}><button type="button" disabled={busy} onClick={()=>void toggleAppointmentHistory(a.id)} style={{...buttonSecondary,minHeight:32,padding:"6px 9px"}}>{appointmentHistoryId===a.id?"Hide history":"History"}</button>
              {["owner","admin","dentist","receptionist"].includes(session.role) && <>{a.status==="scheduled" && <button type="button" disabled={busy} onClick={()=>beginAppointmentReschedule(a)} style={{...buttonSecondary,minHeight:32,padding:"6px 9px"}}>Reschedule</button>}{["arrived","in_treatment","completed","no_show","cancelled"].filter(s=>s!==a.status).map(s=><button key={s} type="button" disabled={busy} onClick={()=>void changeAppointmentStatus(a.id,s)} style={{...buttonSecondary,minHeight:32,padding:"6px 9px"}}>{s.replaceAll("_"," ")}</button>)}</>}
            </div>
            {appointmentHistoryId===a.id && <div style={{marginTop:10,padding:10,borderRadius:8,background:"#F8FAFC"}}><strong>Appointment history</strong>{appointmentHistory.length?appointmentHistory.map(event=><div key={event.id} style={{padding:"8px 0",borderTop:"1px solid #E2E8F0",fontSize:13}}><strong>{event.action.replaceAll("_"," ")}</strong><div>{new Date(event.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · {event.actorName}</div><div style={{color:"#52627A"}}>{JSON.stringify(event.details)}</div></div>):<p style={muted}>No recorded appointment events.</p>}</div>}
            {reschedulingAppointmentId===a.id && <form onSubmit={saveAppointmentReschedule} style={{...formGrid,marginTop:12,padding:12,border:"1px solid #CBD5E1",borderRadius:10}}>
              <h3 style={{gridColumn:"1/-1",margin:0}}>Reschedule appointment</h3>
              <Field label="Branch"><select required value={appointmentEditDraft.branchId} onChange={e=>setAppointmentEditDraft(v=>({...v,branchId:e.target.value}))} style={fieldStyle}>{appointmentBranches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="Dentist"><select value={appointmentEditDraft.dentistUserId} onChange={e=>setAppointmentEditDraft(v=>({...v,dentistUserId:e.target.value}))} style={fieldStyle}><option value="">Unassigned</option>{dentists.map(d=><option key={d.userId} value={d.userId}>{d.fullName}</option>)}</select></Field>
              <Field label="New date and time (India)"><input required type="datetime-local" value={appointmentEditDraft.startsAt} onChange={e=>setAppointmentEditDraft(v=>({...v,startsAt:e.target.value}))} style={fieldStyle}/></Field>
              <Field label="Duration"><select value={appointmentEditDraft.duration} onChange={e=>setAppointmentEditDraft(v=>({...v,duration:e.target.value}))} style={fieldStyle}>{[15,20,30,45,60,90].map(m=><option key={m} value={m}>{m} minutes</option>)}</select></Field>
              <Field label="Reason"><input maxLength={300} value={appointmentEditDraft.reason} onChange={e=>setAppointmentEditDraft(v=>({...v,reason:e.target.value}))} style={fieldStyle}/></Field>
              <div style={{display:"flex",gap:8}}><button disabled={busy} style={buttonPrimary}>Save reschedule</button><button type="button" disabled={busy} onClick={()=>setReschedulingAppointmentId("")} style={buttonSecondary}>Cancel</button></div>
            </form>}
          </div>) : <p>No recent or upcoming local appointments in the schedule window.</p>}
          <p style={{fontSize:12,color:"#64748B"}}>Bookings are stored locally. Dentist overlap checks and appointment audit records are enforced by the desktop service.</p>
        </Panel>
        <Panel>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><h2 style={{marginTop:0}}>Patient register</h2><strong>{patients.length} records shown</strong></div>
          <form onSubmit={searchLocalPatients} style={{display:"flex",gap:10,alignItems:"end",flexWrap:"wrap",marginBottom:14}}>
            <Field label="Search name, patient ID or mobile"><input value={patientSearch} onChange={e=>setPatientSearch(e.target.value)} placeholder="Enter name, PD code or phone" style={fieldStyle}/></Field>
            <Field label="Filter by branch"><select value={patientSearchBranch} onChange={e=>setPatientSearchBranch(e.target.value)} style={fieldStyle}><option value="">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            {["owner","admin"].includes(session.role) && <label style={{display:"flex",alignItems:"center",gap:6,fontSize:13}}><input type="checkbox" checked={includeArchivedPatients} onChange={e=>setIncludeArchivedPatients(e.target.checked)}/> Include archived</label>}
            <button disabled={busy} style={buttonPrimary}>Search patients</button>
            <button type="button" disabled={busy} onClick={()=>{setPatientSearch("");setPatientSearchBranch("");setIncludeArchivedPatients(false);void refreshPatients();}} style={buttonSecondary}>Clear</button>
          </form>
          {patients.length ? <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr>{["Patient","Patient ID","Mobile","Branch","Medical alerts"].map(x=><th key={x} style={tableHead}>{x}</th>)}</tr></thead><tbody>{patients.map((patient:any)=><tr key={patient.id}><td style={tableCell}><strong>{patient.fullName}</strong>{patient.archived && <div style={{color:"#B45309",fontSize:12}}>Archived · {patient.archivedAt ? new Date(patient.archivedAt).toLocaleDateString("en-IN") : ""}</div>}<div>{!patient.archived && <button type="button" onClick={() => void openLocalPatient(patient.id)} disabled={busy} style={{...buttonSecondary,minHeight:32,padding:"6px 10px",marginTop:6}}>Open local record</button>}</div></td><td style={tableCell}>{patient.patientCode}</td><td style={tableCell}>{patient.phone}</td><td style={tableCell}>{patient.branchName||"—"}</td><td style={tableCell}>{patient.medicalAlerts.join(", ")||"None"}</td></tr>)}</tbody></table></div> : <p style={{color:"#64748B"}}>No local patients yet. Register a test patient to verify this workflow.</p>}
        </Panel>
        {selectedPatientId && patientDetail && <Panel>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
            <div><h2 style={{marginTop:0}}>{patientDetail.fullName}</h2><p style={{color:"#52627A"}}>{patientDetail.patientCode} · {patientDetail.phone} · {patientDetail.branchName || "No branch"}</p></div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{["owner","admin","receptionist"].includes(session.role) && <button type="button" onClick={()=>{setPatientEditDraft({fullName:patientDetail.fullName,phone:patientDetail.phone,dateOfBirth:patientDetail.dateOfBirth||"",gender:patientDetail.gender||"Prefer not to say",address:patientDetail.address||"",emergencyContact:patientDetail.emergencyContact||"",phoneRelationLabel:patientDetail.phoneRelationLabel||"Self",medicalAlerts:(patientDetail.medicalAlerts||[]).join(", "),whatsappOptOut:Boolean(patientDetail.whatsappOptOut),branchId:patientDetail.branchId||""});setShowPatientEdit(v=>!v);}} style={buttonSecondary}>Edit patient</button>}{["owner","admin"].includes(session.role) && <button type="button" disabled={busy} onClick={()=>void archiveLocalPatient(selectedPatientId)} style={buttonSecondary}>Archive patient</button>}<button type="button" onClick={() => { setSelectedPatientId(""); setPatientDetail(null); setClinicalNotes([]); setChartSessions([]); setSurfaceItems([]);setShowPatientEdit(false); }} style={buttonSecondary}>Close record</button></div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
            <div><strong>Date of birth</strong><p>{patientDetail.dateOfBirth || "Not recorded"}</p></div>
            <div><strong>Gender</strong><p>{patientDetail.gender || "Not recorded"}</p></div>
            <div><strong>Address</strong><p>{patientDetail.address || "Not recorded"}</p></div>
            <div><strong>Emergency contact</strong><p>{patientDetail.emergencyContact || "Not recorded"}</p></div>
            <div><strong>Medical alerts</strong><p>{(patientDetail.medicalAlerts || []).join(", ") || "None recorded"}</p></div>
          </div>
          {showPatientEdit && <form onSubmit={savePatientEdits} style={{...formGrid,marginTop:18,padding:14,border:"1px solid #CBD5E1",borderRadius:12}}>
            <h3 style={{gridColumn:"1/-1",margin:0}}>Edit patient details</h3>
            <Field label="Full name"><input required minLength={2} maxLength={120} value={patientEditDraft.fullName} onChange={e=>setPatientEditDraft(v=>({...v,fullName:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Mobile number"><input required value={patientEditDraft.phone} onChange={e=>setPatientEditDraft(v=>({...v,phone:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Date of birth"><input type="date" value={patientEditDraft.dateOfBirth} onChange={e=>setPatientEditDraft(v=>({...v,dateOfBirth:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Gender"><select value={patientEditDraft.gender} onChange={e=>setPatientEditDraft(v=>({...v,gender:e.target.value}))} style={fieldStyle}><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></Field>
            <Field label="Address"><input maxLength={500} value={patientEditDraft.address} onChange={e=>setPatientEditDraft(v=>({...v,address:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Emergency contact"><input maxLength={120} value={patientEditDraft.emergencyContact} onChange={e=>setPatientEditDraft(v=>({...v,emergencyContact:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Phone belongs to"><input maxLength={40} value={patientEditDraft.phoneRelationLabel} onChange={e=>setPatientEditDraft(v=>({...v,phoneRelationLabel:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Branch"><select required value={patientEditDraft.branchId} onChange={e=>setPatientEditDraft(v=>({...v,branchId:e.target.value}))} style={fieldStyle}><option value="">Select branch</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Medical alerts (comma separated)"><input value={patientEditDraft.medicalAlerts} onChange={e=>setPatientEditDraft(v=>({...v,medicalAlerts:e.target.value}))} style={fieldStyle}/></Field>
            <label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={patientEditDraft.whatsappOptOut} onChange={e=>setPatientEditDraft(v=>({...v,whatsappOptOut:e.target.checked}))}/> Opt out of WhatsApp messages</label>
            <div style={{display:"flex",gap:8}}><button disabled={busy} style={buttonPrimary}>Save changes</button><button type="button" onClick={()=>setShowPatientEdit(false)} style={buttonSecondary}>Cancel</button></div>
          </form>}
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>Clinical notes</h3>
          {clinicalNotes.length ? clinicalNotes.map(note=><article key={note.id} style={{padding:"12px 0",borderBottom:"1px solid #E2E8F0"}}>
            <strong>{new Date(note.createdAt).toLocaleString("en-IN")} · {note.authorName}</strong> <span>{note.signed ? "Signed" : "Unsigned"}</span>
            {(["subjective","objective","assessment","planText","prescriptionSummary"] as const).map(field=>note[field] ? <p key={field}><b>{field === "planText" ? "Plan" : field === "prescriptionSummary" ? "Prescription" : field[0].toUpperCase()+field.slice(1)}:</b> {note[field]}</p> : null)}
          </article>) : <p>No local clinical notes recorded.</p>}
          {["owner","admin","dentist","assistant"].includes(session.role) && <form onSubmit={saveLocalClinicalNote} style={{...formGrid,marginTop:18}}>
            {([["subjective","Subjective"],["objective","Objective"],["assessment","Assessment"],["planText","Plan"],["prescriptionSummary","Prescription summary"]] as const).map(([field,label])=><Field key={field} label={label}><textarea maxLength={5000} rows={2} value={noteDraft[field]} onChange={e=>setNoteDraft(current=>({...current,[field]:e.target.value}))} style={fieldStyle}/></Field>)}
            <button disabled={busy} style={buttonPrimary}>Save clinical note locally</button>
          </form>}
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>FDI chart examinations</h3>
          <form onSubmit={createLocalExam} style={{...formGrid,marginBottom:18}}>
            <Field label="Examination date"><input required type="date" max={new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})} value={examDate} onChange={e=>setExamDate(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Examination title"><input required maxLength={160} value={examTitle} onChange={e=>setExamTitle(e.target.value)} style={fieldStyle}/></Field>
            <button disabled={busy || !["owner","admin","dentist"].includes(session.role)} style={buttonPrimary}>Create FDI examination</button>
          </form>
          {chartSessions.length ? chartSessions.map(chartSession=><div key={chartSession.id} style={{padding:"10px 0",borderBottom:"1px solid #E2E8F0"}}>
            <strong>{chartSession.examinationDate} · {chartSession.title}</strong> — {chartSession.status} · {chartSession.findingCount} findings {chartSession.signedByName ? "· Signed by "+chartSession.signedByName : ""}
            {chartSession.status === "OPEN" && ["owner","admin","dentist"].includes(session?.role || "") && <button type="button" disabled={busy} onClick={() => void signLocalExam(chartSession.id)} style={{...buttonSecondary,marginLeft:8}}>Sign & lock</button>}
            {chartSession.status !== "OPEN" && <button type="button" disabled={busy || !["owner","admin","dentist"].includes(session.role || "")} onClick={() => void copyForwardExam(chartSession.id)} style={{...buttonSecondary,marginLeft:8}}>Copy forward</button>}
            {chartSession.id === chartSessions[0].id && surfaceItems.length > 0 && <ul>{surfaceItems.map(item=><li key={item.id}>FDI {item.fdiCode} · {item.surfaceCode} · {item.findingCode} · {item.lifecycleState}{item.notes ? " — "+item.notes : ""}</li>)}</ul>}
          </div>) : <p>No local dental examinations recorded yet.</p>}
          {chartSessions.length > 1 && chartSessions[0] && <section aria-label="Previous and current FDI chart comparison" style={{margin:"20px 0",padding:16,border:"1px solid #DCE4EF",borderRadius:12}}>
            <h4 style={{marginTop:0}}>2D chart comparison · Previous vs current</h4>
            <p style={{fontSize:13,color:"#52627A"}}>Compare the active examination with an earlier dated examination for this patient. “Not recorded now” is not interpreted as clinically resolved.</p>
            <div style={{display:"flex",gap:10,alignItems:"end",flexWrap:"wrap"}}>
              <div style={{minWidth:260,flex:"1 1 260px"}}>
                <Field label="Previous examination"><select value={comparisonSessionId} onChange={e=>void loadComparisonSession(e.target.value)} style={fieldStyle}>
                  <option value="">Select an earlier examination</option>
                  {chartSessions.slice(1).map(s=><option key={s.id} value={s.id}>{s.examinationDate} · {s.title} · {s.status}</option>)}
                </select></Field>
              </div>
              {comparisonBusy && <span style={{fontSize:12,color:"#52627A"}}>Loading earlier chart…</span>}
            </div>
            {comparisonSessionId && !comparisonBusy && <DesktopFdiComparison previousItems={comparisonItems} currentItems={surfaceItems}
              previousImages={comparisonImages.previous} currentImages={comparisonImages.current}
              previousSession={chartSessions.find(s=>s.id===comparisonSessionId)} currentSession={chartSessions[0]}/>}
            {!comparisonSessionId && <p style={{fontSize:12,color:"#64748B",marginBottom:0}}>Choose an earlier examination to view the side-by-side comparison.</p>}
          </section>}
          {chartSessions[0] && <section aria-label="Interactive FDI odontogram" style={{margin:"18px 0",padding:16,border:"1px solid #DCE4EF",borderRadius:12,background:"#F8FAFC"}}>
            <h4 style={{marginTop:0}}>Interactive tooth chart</h4>
            <p style={{fontSize:13,color:"#52627A"}}>Select a tooth surface to populate the clinical finding form. Recorded findings are highlighted by lifecycle state.</p>
            <DesktopFdiOdontogram
              items={surfaceItems}
              dentitionType={chartDraft.dentitionType}
              selectedTooth={chartDraft.fdiCode}
              selectedSurface={chartDraft.surfaceCode}
              disabled={chartSessions[0].status !== "OPEN" || !["owner","admin","dentist"].includes(session.role)}
              onSelect={(dentitionType,fdiCode,surfaceCode)=>setChartDraft(current=>({...current,dentitionType,fdiCode,surfaceCode}))}
            />
          </section>}
          {chartSessions[0] && <section aria-label="Individual tooth 3D viewer" style={{margin:"18px 0",padding:16,border:"1px solid #DCE4EF",borderRadius:12}}>
            <h4 style={{marginTop:0}}>Individual tooth 3D viewer</h4>
            <p style={{fontSize:13,color:"#52627A"}}>The selected FDI tooth is highlighted in the rotatable educational anatomy model. Drag to rotate and use the wheel or pinch to zoom.</p>
            <Tooth3DViewer fdiCode={chartDraft.fdiCode} surfaceCode={chartDraft.surfaceCode}/>
            <p style={{fontSize:11,color:"#64748B",marginBottom:0}}>Educational visualization only; not a diagnostic or treatment-planning model. The supplied anatomy dataset does not include primary teeth or third molars.</p>
          </section>}
          {chartSessions[0]?.status === "OPEN" && ["owner","admin","dentist"].includes(session.role) && <form onSubmit={saveLocalFinding} style={{...formGrid,marginTop:18}}>
            <Field label="Dentition"><select value={chartDraft.dentitionType} onChange={e=>setChartDraft(v=>({...v,dentitionType:e.target.value,fdiCode:e.target.value==="ADULT"?"11":"51"}))} style={fieldStyle}><option value="ADULT">Adult</option><option value="PRIMARY">Primary</option></select></Field>
            <Field label="FDI tooth"><select required value={chartDraft.fdiCode} onChange={e=>setChartDraft(v=>({...v,fdiCode:e.target.value,surfaceCode:"WHOLE"}))} style={fieldStyle}>{(chartDraft.dentitionType === "ADULT" ? ADULT_FDI_OPTIONS : PRIMARY_FDI_OPTIONS).map(code=><option key={code} value={code}>{code}</option>)}</select></Field>
            <Field label="Surface"><select value={chartDraft.surfaceCode} onChange={e=>setChartDraft(v=>({...v,surfaceCode:e.target.value}))} style={fieldStyle}>{validSurfaces(chartDraft.fdiCode).map(x=><option key={x}>{x}</option>)}</select></Field>
            <Field label="Finding"><select value={chartDraft.findingCode} onChange={e=>setChartDraft(v=>({...v,findingCode:e.target.value}))} style={fieldStyle}>{["CARIES","RESTORATION","FRACTURE","SEALANT","RCT","CROWN","EXTRACTION","IMPLANT","OTHER"].map(x=><option key={x}>{x}</option>)}</select></Field>
            <Field label="Lifecycle"><select value={chartDraft.lifecycleState} onChange={e=>setChartDraft(v=>({...v,lifecycleState:e.target.value}))} style={fieldStyle}><option value="BASELINE">Baseline</option><option value="PLANNED">Planned</option><option value="COMPLETED">Completed</option></select></Field>
            <Field label="Notes"><input maxLength={1500} value={chartDraft.notes} onChange={e=>setChartDraft(v=>({...v,notes:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy}>Save FDI finding</button>
          </form>}
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>RVG and dental images</h3>
          {["owner","admin","dentist","assistant"].includes(session.role) && <form onSubmit={importLocalRadiograph} style={{...formGrid,marginBottom:16}}>
            <Field label="Image type"><select value={radiographType} onChange={e=>setRadiographType(e.target.value)} style={fieldStyle}><option value="RVG">Intraoral RVG</option><option value="OPG">OPG / panoramic</option><option value="CBCT">CBCT export image</option><option value="INTRAORAL_PHOTO">Intraoral photograph</option><option value="OTHER">Other dental image</option></select></Field>
            <Field label="Image label"><input maxLength={160} value={radiographLabel} onChange={e=>setRadiographLabel(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Examination (optional)"><select value={radiographSessionId} onChange={e=>setRadiographSessionId(e.target.value)} style={fieldStyle}><option value="">Leave unassigned</option>{chartSessions.filter(s=>s.status==="OPEN").map(s=><option key={s.id} value={s.id}>{s.examinationDate} · {s.title}</option>)}</select></Field>\n            <Field label="FDI tooth (optional)"><select value={radiographFdi} onChange={e=>setRadiographFdi(e.target.value)} style={fieldStyle}><option value="">Unassigned / whole mouth</option>{[...ADULT_FDI_OPTIONS,...PRIMARY_FDI_OPTIONS].map(code=><option key={code}>{code}</option>)}</select></Field>
            <button type="submit" disabled={busy} style={buttonPrimary}>Import RVG / image</button>
          </form>}
          {radiographs.length ? <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:10}}>
            {radiographs.map(image=><button key={image.id} type="button" onClick={()=>void openLocalRadiograph(image.id)} disabled={busy} style={{...buttonSecondary,textAlign:"left",fontWeight:500}}>
              <strong>{image.label}</strong><div style={{fontSize:12}}>{image.imageType} · {image.fdiCode ? "FDI "+image.fdiCode : "Unassigned"} · {image.chartSessionId ? "Linked to examination" : "Unassigned exam"} · {(image.byteSize/1024).toFixed(0)} KB</div>
              <div style={{fontSize:11,color:"#52627A"}}>{new Date(image.uploadedAt).toLocaleString("en-IN")}</div>
            </button>)}
          </div> : <p>No local dental images uploaded.</p>}
          {selectedRadiograph && <div style={{marginTop:16,padding:12,border:"1px solid #DCE4EF",borderRadius:10}}>
            <strong>{selectedRadiograph.label} {selectedRadiograph.fdiCode ? "· FDI "+selectedRadiograph.fdiCode : ""}</strong>
            <img alt={selectedRadiograph.label} src={"data:"+selectedRadiograph.mimeType+";base64,"+selectedRadiograph.base64} style={{display:"block",maxWidth:"100%",maxHeight:420,objectFit:"contain",marginTop:10}}/>
          </div>}
          <p style={{fontSize:12,color:"#64748B"}}>Images are AES-256-GCM encrypted before being stored inside the encrypted local SQLite database. JPEG, PNG and WebP files up to 20 MB are supported.</p>
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>Treatment plans and estimates</h3>
          {["owner","admin","dentist"].includes(session.role) && <form onSubmit={createLocalTreatmentPlan} style={{...formGrid,marginBottom:16}}>
            <Field label="Plan title"><input required minLength={2} maxLength={160} value={planDraft.title} onChange={e=>setPlanDraft(v=>({...v,title:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Procedure"><select required value={planDraft.procedureName} onChange={e=>setPlanDraft(v=>({...v,procedureName:e.target.value}))} style={fieldStyle}><option value="">Choose procedure</option>{["Consultation","Scaling and polishing","Fluoride application","Pit and fissure sealant","Composite restoration","GIC restoration","Amalgam restoration","Root canal treatment - anterior","Root canal treatment - premolar","Root canal treatment - molar","Post and core","Zirconia crown","PFM crown","Metal crown","Ceramic crown","Bridge","Veneer","Inlay / onlay","Complete denture","Removable partial denture","Extraction","Surgical extraction","Implant placement","Implant crown","Orthodontic treatment","Night guard","Other"].map(x=><option key={x}>{x}</option>)}</select></Field>
            {planDraft.procedureName === "Other" && <Field label="Custom procedure"><input required minLength={2} maxLength={160} value={customProcedureName} onChange={e=>setCustomProcedureName(e.target.value)} style={fieldStyle}/></Field>}
            <Field label="FDI tooth (optional)"><select value={planDraft.fdiCode} onChange={e=>setPlanDraft(v=>({...v,fdiCode:e.target.value}))} style={fieldStyle}><option value="">Not tooth-specific</option>{[...ADULT_FDI_OPTIONS,...PRIMARY_FDI_OPTIONS].map(code=><option key={code}>{code}</option>)}</select></Field>
            <Field label="Quantity"><input required type="number" min="1" max="50" step="1" value={planDraft.quantity} onChange={e=>setPlanDraft(v=>({...v,quantity:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Unit fee (₹)"><input required type="number" min="0" max="10000000" step="0.01" value={planDraft.feeRupees} onChange={e=>setPlanDraft(v=>({...v,feeRupees:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Plan notes"><input maxLength={2000} value={planDraft.notes} onChange={e=>setPlanDraft(v=>({...v,notes:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy} style={buttonPrimary}>Save treatment plan</button>
          </form>}
          {treatmentPlans.length ? treatmentPlans.map(plan=><div key={plan.id} style={{padding:"12px 0",borderTop:"1px solid #E2E8F0"}}>
            <strong>{plan.title}</strong> · {plan.status} · <b>{new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(plan.totalAmountPaise/100)}</b>
            <div style={{fontSize:12,color:"#52627A"}}>{plan.itemCount} item(s) · Created {new Date(plan.createdAt).toLocaleDateString("en-IN")}</div>
            {plan.status === "DRAFT" && ["owner","admin","dentist"].includes(session.role) && <button type="button" disabled={busy} onClick={()=>void changeTreatmentPlanStatus(plan.id,"ACTIVE")} style={{...buttonSecondary,marginTop:6}}>Activate plan</button>}
            {plan.status === "ACTIVE" && ["owner","admin","dentist"].includes(session.role) && <div style={{display:"flex",gap:6,marginTop:6}}><button type="button" disabled={busy} onClick={()=>void changeTreatmentPlanStatus(plan.id,"COMPLETED")} style={buttonSecondary}>Mark completed</button><button type="button" disabled={busy} onClick={()=>void changeTreatmentPlanStatus(plan.id,"CANCELLED")} style={buttonSecondary}>Cancel</button></div>}
          </div>) : <p>No local treatment plans recorded.</p>}
          <p style={{fontSize:12,color:"#64748B"}}>Treatment plan amounts are estimates in INR. Billing is now connected to local invoice and payment records.</p>          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>Local billing and payments</h3>
          {treatmentPlans.filter(p=>["ACTIVE","COMPLETED"].includes(p.status)).map(plan=><div key={plan.id} style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:8}}>
            <span>{plan.title} · {new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(plan.totalAmountPaise/100)}</span>
            {["owner","admin","dentist","receptionist"].includes(session.role) && <button type="button" disabled={busy} onClick={()=>void createLocalInvoice(plan.id)} style={buttonSecondary}>Create draft invoice</button>}
          </div>)}
          {invoices.length ? invoices.map(invoice=><div key={invoice.id} style={{padding:"10px 0",borderTop:"1px solid #E2E8F0"}}>
            <strong>{invoice.invoiceNumber}</strong> · {invoice.status} · <b>{new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(invoice.totalPaise/100)}</b>
            <div style={{fontSize:12,color:"#52627A"}}>Paid {new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(invoice.paidPaise/100)} · Balance {new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format((invoice.totalPaise-invoice.paidPaise)/100)}</div>
            {invoice.status === "DRAFT" && ["owner","admin","dentist","receptionist"].includes(session.role) && <button type="button" disabled={busy} onClick={()=>void issueLocalInvoice(invoice.id)} style={{...buttonSecondary,marginTop:6}}>Issue invoice</button>}
            {["ISSUED","PARTIALLY_PAID"].includes(invoice.status) && ["owner","admin","dentist","receptionist"].includes(session.role) && <button type="button" disabled={busy} onClick={()=>setPaymentDraft(v=>({...v,invoiceId:invoice.id,amountRupees:((invoice.totalPaise-invoice.paidPaise)/100).toFixed(2)}))} style={{...buttonSecondary,marginTop:6}}>Record payment</button>}
          </div>) : <p>No local invoices yet.</p>}
          {paymentDraft.invoiceId && <form onSubmit={recordLocalPayment} style={{...formGrid,marginTop:12}}>
            <Field label="Payment amount (₹)"><input required type="number" min="0.01" step="0.01" value={paymentDraft.amountRupees} onChange={e=>setPaymentDraft(v=>({...v,amountRupees:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Method"><select value={paymentDraft.paymentMethod} onChange={e=>setPaymentDraft(v=>({...v,paymentMethod:e.target.value as LocalPaymentMethod}))} style={fieldStyle}><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option></select></Field>
            <Field label="Reference (optional)"><input maxLength={160} value={paymentDraft.reference} onChange={e=>setPaymentDraft(v=>({...v,reference:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy} style={buttonPrimary}>Save payment</button>
            <button type="button" disabled={busy} onClick={()=>setPaymentDraft(v=>({...v,invoiceId:""}))} style={buttonSecondary}>Close</button>
          </form>}
          <p style={{fontSize:12,color:"#64748B"}}>Invoices are generated from active/completed treatment plans. Payment entries are append-only; overpayments are blocked. This milestone does not yet calculate GST, issue a statutory tax invoice, or integrate a payment gateway.</p>
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>Laboratory orders</h3>
          <form onSubmit={createLocalLabOrder} style={formGrid}>
            <Field label="Work type (select multiple)"><select multiple value={selectedLabWorkTypes} onChange={e=>setSelectedLabWorkTypes(Array.from(e.target.selectedOptions).map(x=>x.value))} style={{...fieldStyle,minHeight:112}}>{["Zirconia Crown","PFM Crown","Metal Crown","E.max / Lithium Disilicate Crown","Full Denture","Removable Partial Denture","Flexible Denture","Implant Crown","Bridge","Inlay / Onlay","Veneer","Orthodontic Appliance","Night Guard","Sports Mouthguard","Temporary Crown","Maryland Bridge","Other"].map(x=><option key={x}>{x}</option>)}</select><span style={{fontSize:11,color:"#64748B"}}>Hold Ctrl while selecting more than one work type.</span></Field>
            {selectedLabWorkTypes.includes("Other") && <Field label="Custom work type"><input required value={customLabWorkType} onChange={e=>setCustomLabWorkType(e.target.value)} maxLength={160} style={fieldStyle}/></Field>}
            <Field label="Restoration material"><select value={labMaterialPreset} onChange={e=>setLabMaterialPreset(e.target.value)} style={fieldStyle}>{["Zirconia","PFM / porcelain fused to metal","E.max / lithium disilicate","Full metal","Cobalt-chromium","Titanium","Acrylic","Flexible nylon","Composite resin","Glass ionomer","PMMA provisional","Ceramic","Other"].map(x=><option key={x}>{x}</option>)}</select></Field>
            {labMaterialPreset === "Other" && <Field label="Custom material"><input required maxLength={100} value={customLabMaterial} onChange={e=>setCustomLabMaterial(e.target.value)} style={fieldStyle}/></Field>}
            <Field label="Shade"><input maxLength={40} placeholder="e.g. A2" value={labDraft.shade} onChange={e=>setLabDraft(v=>({...v,shade:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="FDI tooth (optional)"><select value={labDraft.fdiCode} onChange={e=>setLabDraft(v=>({...v,fdiCode:e.target.value}))} style={fieldStyle}><option value="">Not specified</option>{[...ADULT_FDI_OPTIONS,...PRIMARY_FDI_OPTIONS].map(tooth=><option key={tooth}>{tooth}</option>)}</select></Field>
            <Field label="Dental laboratory"><input required minLength={2} maxLength={160} value={labDraft.labName} onChange={e=>setLabDraft(v=>({...v,labName:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Technician"><input maxLength={120} value={labDraft.technicianName} onChange={e=>setLabDraft(v=>({...v,technicianName:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Due date"><input required type="date" value={labDraft.dueDate} onChange={e=>setLabDraft(v=>({...v,dueDate:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Lab fee (₹)"><input required type="number" min="0" step="0.01" value={labDraft.feeRupees} onChange={e=>setLabDraft(v=>({...v,feeRupees:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Treatment plan (optional)"><select value={labDraft.treatmentPlanId} onChange={e=>setLabDraft(v=>({...v,treatmentPlanId:e.target.value}))} style={fieldStyle}><option value="">No linked plan</option>{treatmentPlans.filter(p=>["ACTIVE","COMPLETED"].includes(p.status)).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
            <Field label="Instructions"><input maxLength={3000} value={labDraft.instructions} onChange={e=>setLabDraft(v=>({...v,instructions:e.target.value}))} style={fieldStyle}/></Field>
            {["owner","admin","dentist","receptionist"].includes(session.role) && <button disabled={busy} style={buttonPrimary}>Create laboratory order</button>}
          </form>
          {labOrders.length ? labOrders.map(order=><div key={order.id} style={{padding:"12px 0",borderTop:"1px solid #E2E8F0"}}>
            <strong>{order.orderNumber}</strong> · {order.workType} · {order.status}
            <div style={{fontSize:12,color:"#52627A"}}>{order.labName}{order.technicianName ? " · "+order.technicianName : ""} · Tooth {order.fdiCode || "—"} · Due {order.dueDate} · {new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(order.feePaise/100)}</div>
            {order.shade ? <div style={{fontSize:12,color:"#52627A"}}>Shade: {order.shade} · Material: {order.restorationMaterial || "—"}</div> : null}
            <div style={{fontSize:12,color:"#64748B"}}>{order.instructions} · {order.eventCount} history events</div>
            {["owner","admin","dentist","receptionist"].includes(session.role) && <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>
              {({DRAFT:["SENT_TO_LAB","CANCELLED"],SENT_TO_LAB:["IN_PROGRESS","READY","CANCELLED"],IN_PROGRESS:["READY","CANCELLED"],READY:["DELIVERED","IN_PROGRESS"]} as Record<string,string[]>)[order.status]?.map(next=><button key={next} type="button" disabled={busy} onClick={()=>void changeLabOrderStatus(order.id,next)} style={buttonSecondary}>{next.replaceAll("_"," ")}</button>)}
            </div>}
          </div>) : <p>No laboratory orders recorded for this patient.</p>}
          <p style={{fontSize:12,color:"#64748B"}}>Orders and status history are stored locally. Dispatch, technician updates, ready-for-collection and delivery are tracked; inventory consumption is now linked to the local stock ledger; supplier integration is not yet connected.</p>
          <hr style={{border:0,borderTop:"1px solid #E2E8F0",margin:"18px 0"}}/>
          <h3>Local inventory and stock control</h3>
          <form onSubmit={createInventoryItem} style={formGrid}>
            <Field label="Item name"><input required minLength={2} maxLength={160} value={inventoryDraft.itemName} onChange={e=>setInventoryDraft(v=>({...v,itemName:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Category"><input maxLength={80} value={inventoryDraft.category} onChange={e=>setInventoryDraft(v=>({...v,category:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Unit"><select value={inventoryDraft.unit} onChange={e=>setInventoryDraft(v=>({...v,unit:e.target.value}))} style={fieldStyle}>{["PCS","G","KG","ML","L","PACK"].map(unit=><option key={unit}>{unit}</option>)}</select></Field>
            <Field label="Low-stock threshold"><input type="number" min="0" step="0.001" value={inventoryDraft.reorderQuantity} onChange={e=>setInventoryDraft(v=>({...v,reorderQuantity:e.target.value}))} style={fieldStyle}/></Field>
            {["owner","admin","dentist","receptionist"].includes(session.role) && <button disabled={busy} style={buttonPrimary}>Add inventory item</button>}
          </form>
          {inventoryItems.length ? inventoryItems.map(item=><div key={item.id} style={{padding:"10px 0",borderTop:"1px solid #E2E8F0"}}>
            <strong>{item.itemName}</strong> · {item.category} · {item.currentQuantityMilli/1000} {item.unit}
            {item.lowStock ? <strong style={{color:"#B45309"}}> · LOW STOCK</strong> : null}
            <div style={{fontSize:12,color:"#64748B"}}>Reorder at {item.reorderLevelMilli/1000} {item.unit}</div>
            <button type="button" onClick={()=>void showInventoryMovements(item.id)} style={{...buttonSecondary,marginTop:6}}>View movement history</button>
          </div>) : <p>No local inventory items yet.</p>}
          {selectedInventoryItemId && <div style={{marginTop:12,padding:12,background:"#F5F7FA",borderRadius:8}}><strong>Stock movement history</strong>{inventoryMovements.length ? inventoryMovements.map(m=><div key={m.id} style={{fontSize:12,padding:"6px 0",borderTop:"1px solid #E2E8F0"}}>{m.movementType.replaceAll("_"," ")} · {m.signedDeltaMilli/1000} · {new Date(m.createdAt).toLocaleString("en-IN")} {m.notes}</div>) : <p>No movements recorded.</p>}</div>}
          <form onSubmit={moveInventoryStock} style={{...formGrid,marginTop:12}}>
            <Field label="Stock item"><select required value={stockDraft.itemId} onChange={e=>setStockDraft(v=>({...v,itemId:e.target.value}))} style={fieldStyle}><option value="">Select item</option>{inventoryItems.map(item=><option key={item.id} value={item.id}>{item.itemName} · {item.currentQuantityMilli/1000} {item.unit}</option>)}</select></Field>
            <Field label="Movement"><select value={stockDraft.movementType} onChange={e=>setStockDraft(v=>({...v,movementType:e.target.value}))} style={fieldStyle}><option value="STOCK_IN">Stock in</option><option value="STOCK_OUT">Stock out</option><option value="ADJUSTMENT">Decrease / adjustment</option></select></Field>
            <Field label="Quantity"><input required type="number" min="0.001" step="0.001" value={stockDraft.quantity} onChange={e=>setStockDraft(v=>({...v,quantity:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Movement note"><input maxLength={1000} value={stockDraft.notes} onChange={e=>setStockDraft(v=>({...v,notes:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy || !stockDraft.itemId} style={buttonPrimary}>Save stock movement</button>
          </form>
          {["owner","admin","dentist","receptionist"].includes(session.role) && labOrders.filter(order=>["SENT_TO_LAB","IN_PROGRESS","READY"].includes(order.status)).map(order=><button key={order.id} type="button" disabled={busy || !inventoryItems.length} onClick={()=>setConsumeDraft(v=>({...v,orderId:order.id}))} style={{...buttonSecondary,marginTop:8,marginRight:8}}>Consume stock for {order.orderNumber}</button>)}
          {consumeDraft.orderId && <form onSubmit={consumeLabStock} style={{...formGrid,marginTop:12}}>
            <Field label="Inventory material"><select required value={consumeDraft.itemId} onChange={e=>setConsumeDraft(v=>({...v,itemId:e.target.value}))} style={fieldStyle}><option value="">Select material</option>{inventoryItems.map(item=><option key={item.id} value={item.id}>{item.itemName} · {item.unit}</option>)}</select></Field>
            <Field label="Quantity"><input required type="number" min="0.001" step="0.001" value={consumeDraft.quantity} onChange={e=>setConsumeDraft(v=>({...v,quantity:e.target.value}))} style={fieldStyle}/></Field>
            <Field label="Consumption note"><input maxLength={1000} value={consumeDraft.notes} onChange={e=>setConsumeDraft(v=>({...v,notes:e.target.value}))} style={fieldStyle}/></Field>
            <button disabled={busy || !consumeDraft.itemId} style={buttonPrimary}>Deduct for lab order</button>
            <button type="button" disabled={busy} onClick={()=>setConsumeDraft(v=>({...v,orderId:""}))} style={buttonSecondary}>Cancel</button>
          </form>}
          <p style={{fontSize:12,color:"#64748B"}}>Stock quantities use thousandths of each selected unit. Negative stock is blocked; laboratory consumption is recorded once per item and order. Supplier purchasing and stock valuation are not included yet.</p>
          <p style={{fontSize:12,color:"#64748B"}}>Patient, clinical note, FDI chart, RVG image, appointment and treatment-plan records in this workspace are stored locally.</p>
        </Panel>}
      </>}
      {error && <p role="alert" style={{background:"#FEE2E2",color:"#991B1B",padding:12,borderRadius:8}}>{error}</p>}
      {notice && <p role="status" style={{background:"#DCFCE7",color:"#166534",padding:12,borderRadius:8}}>{notice}</p>}
      <p style={{color:"#64748B",fontSize:12,marginTop:24}}>Development milestone: local authentication, patient registration, clinical notes, FDI chart examinations, appointments, encrypted RVG images, treatment plans, invoices, payments, laboratory orders and inventory movements. Settings and the remaining full-app screens are not yet migrated to local storage.</p>
    </div>
  </main>;
}

const ADULT_FDI_OPTIONS = Array.from({length:4},(_,quadrant)=>Array.from({length:8},(_,index)=>String((quadrant+1)*10+index+1))).flat();
const PRIMARY_FDI_OPTIONS = ["51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"];
function validSurfaces(fdiCode: string) {
  const tooth = String(fdiCode);
  const anterior = Number(tooth[1]) <= 3;
  const upperArch = ["1","2","5","6"].includes(tooth[0]);
  return ["WHOLE","M","D",...(anterior ? ["I","F"] : ["O","B"]),...(upperArch ? ["P"] : ["L"])];
}
function ReportMetric({label,value}:{label:string;value:string|number}) { return <div style={{padding:13,border:"1px solid #DCE4EF",borderRadius:10,background:"#F8FAFC"}}><div style={{fontSize:12,color:"#64748B"}}>{label}</div><strong style={{display:"block",fontSize:19,color:"#0B1F44",marginTop:5}}>{value}</strong></div>; }
function formatINR(paise:number) { return (paise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}); }
const reportRow: CSSProperties = {display:"flex",justifyContent:"space-between",gap:10,padding:"7px 0",borderBottom:"1px solid #E2E8F0",fontSize:13};
const muted: CSSProperties = {color:"#64748B",fontSize:12};
function Panel({children}:{children:ReactNode}) { return <section style={{background:"#FFFFFF",border:"1px solid #DCE4EF",borderRadius:14,padding:22,marginBottom:18,boxShadow:"0 4px 18px rgba(11,31,68,.04)"}}>{children}</section>; }
function Field({label,children}:{label:string;children:React.ReactNode}) { return <label style={{display:"flex",flexDirection:"column",gap:7,fontSize:13,fontWeight:600}}>{label}{children}</label>; }
const formGrid: CSSProperties = {display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:16,alignItems:"end"};
const fieldStyle: React.CSSProperties = {width:"100%",boxSizing:"border-box",padding:"12px 13px",border:"1px solid #CBD5E1",borderRadius:8,fontSize:15,background:"#FFFFFF",color:"#0B1F44"};
const buttonPrimary: React.CSSProperties = {padding:"13px 18px",border:0,borderRadius:8,background:"#007BFF",color:"#FFFFFF",fontWeight:700,cursor:"pointer",minHeight:44};
const buttonSecondary: React.CSSProperties = {...buttonPrimary,background:"#E2E8F0",color:"#0B1F44"};
const localTag: React.CSSProperties = {fontSize:11,fontWeight:700,letterSpacing:1,color:"#166534",background:"#DCFCE7",padding:"8px 11px",borderRadius:20,height:"fit-content"};
const tableHead: React.CSSProperties = {padding:"12px 10px",borderBottom:"2px solid #E2E8F0",fontSize:12,color:"#64748B"};
const tableCell: React.CSSProperties = {padding:"13px 10px",borderBottom:"1px solid #E2E8F0",fontSize:14};
