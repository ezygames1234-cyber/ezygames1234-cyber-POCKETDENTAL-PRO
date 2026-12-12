import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createInvoice, recordInvoicePayment } from "./actions";
import DesktopBillingPage from "./desktop-page";

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const statusLabels: Record<string, string> = { ISSUED: "Issued", PARTIALLY_PAID: "Partially paid", PAID: "Paid", VOID: "Void" };
const todayIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

type InvoiceChartContext = {
  invoice_id: string;
  source_surface_item_id: string;
  patient_id: string;
  dentition_type: string;
  fdi_code: string;
  surface_code: string;
  finding_code: string;
  examination_date: string | null;
  examination_title: string | null;
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ created?: string; payment?: string; patient?: string; description?: string; source?: string; duplicate?: string; practice?: string }> }) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopBillingPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [{ data: memberships, error: memberError }, params] = await Promise.all([
    supabase.from("practice_members").select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(100),
    searchParams
  ]);
  if (memberError || !memberships?.length) redirect("/setup/clinic");
  const practiceIds = memberships.map(item => item.practice_id);
  const patientPractice = params.patient
    ? await supabase.from("patients").select("practice_id").eq("id", params.patient).in("practice_id", practiceIds).is("archived_at", null).maybeSingle()
    : { data: null, error: null };
  if (patientPractice.error) {
    console.error("[Billing] Patient clinic prefill lookup failed", {
      code: patientPractice.error.code, message: patientPractice.error.message
    });
    throw new Error("Patient clinic could not be verified. Please reopen billing and select the clinic.");
  }
  const requestedPractice = params.practice || patientPractice.data?.practice_id || memberships[0].practice_id;
  const member = memberships.find(item => item.practice_id === requestedPractice);
  if (!member) redirect(`/billing?practice=${encodeURIComponent(memberships[0].practice_id)}`);
  const prefilledPatientId = patientPractice.data?.practice_id === member.practice_id ? params.patient : undefined;
  const [{ data: patients }, { data: invoices }, { data: payments }, { data: practices }] = await Promise.all([
    supabase.from("patients").select("id, full_name, patient_code").eq("practice_id", member.practice_id).is("archived_at", null).order("full_name"),
    supabase.from("invoices").select("id, patient_id, source_surface_item_id, invoice_number, description, subtotal_paise, tax_paise, total_paise, paid_paise, status, issue_date, due_date, created_at").eq("practice_id", member.practice_id).order("created_at", { ascending: false }).limit(100),
    supabase.from("invoice_payments").select("id, invoice_id, amount_paise, method, reference, received_at").eq("practice_id", member.practice_id).order("received_at", { ascending: false }).limit(300),
    supabase.from("practices").select("id, name").in("id", practiceIds)
  ]);
  const invoiceIds = (invoices ?? []).map(invoice => invoice.id);
  const chartContextResult = invoiceIds.length
    ? await supabase.rpc("get_invoice_chart_context", {
        target_invoice_ids: invoiceIds,
        target_practice_id: member.practice_id
      })
    : { data: [], error: null };
  if (chartContextResult.error) {
    console.error("[Billing] Invoice chart context could not be loaded", {
      code: chartContextResult.error.code, message: chartContextResult.error.message
    });
    throw new Error("Linked FDI chart context could not be verified. Please retry before reviewing invoices.");
  }
  const chartContextByInvoice = new Map<string, InvoiceChartContext>(
    ((chartContextResult.data ?? []) as InvoiceChartContext[]).map(context => [context.invoice_id, context])
  );
  const patientNames = new Map((patients ?? []).map(patient => [patient.id, patient.full_name]));
  const practiceNames = new Map((practices ?? []).map(practice => [practice.id, practice.name]));
  const paymentsByInvoice = new Map<string, typeof payments>();
  for (const payment of payments ?? []) paymentsByInvoice.set(payment.invoice_id, [...(paymentsByInvoice.get(payment.invoice_id) ?? []), payment]);
  const canManage = ["owner", "admin", "receptionist", "accountant"].includes(member.role);
  const totalOutstanding = (invoices ?? []).filter(i => i.status !== "VOID").reduce((sum, i) => sum + i.total_paise - i.paid_paise, 0);
  const totalCollected = (invoices ?? []).reduce((sum, i) => sum + i.paid_paise, 0);

  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Billing &amp; payments</h1><p className="patients-subtitle">Create patient invoices, receive payments and track outstanding balances.</p><form method="get" className="billing-clinic-switch"><label>Clinic<select name="practice" defaultValue={member.practice_id}>{memberships.map(item => <option key={item.practice_id} value={item.practice_id}>{practiceNames.get(item.practice_id) ?? "Clinic"}</option>)}</select></label><button type="submit" className="patient-submit">Open clinic</button></form></div><span className="patients-count">{invoices?.length ?? 0} invoices</span></header>
    {params.created && <div className="patients-success" role="status">Invoice issued successfully.</div>}
    {params.payment && <div className="patients-success" role="status">Payment recorded and invoice balance updated.</div>}
    {params.duplicate && <div className="patients-success" role="status">An invoice has already been created for this completed FDI chart item. Check the invoice list below.</div>}
    <div className="stats-grid stats-grid-three billing-stats">
      <article className="stat-card"><div className="stat-top"><span>Collected on listed invoices</span></div><div className="stat-value">{money(totalCollected)}</div><div className="stat-foot">Recorded receipts</div></article>
      <article className="stat-card"><div className="stat-top"><span>Outstanding balance</span></div><div className="stat-value">{money(totalOutstanding)}</div><div className="stat-foot">Excludes void invoices</div></article>
      <article className="stat-card"><div className="stat-top"><span>Invoices</span></div><div className="stat-value">{invoices?.length ?? 0}</div><div className="stat-foot">Latest 100 clinic invoices</div></article>
    </div>
    {canManage && <section className="patients-card"><div className="patients-card-head"><div><h2>Create invoice</h2><p>Issue an invoice to an existing patient. Amounts are stored in paise.</p>{params.source && <p className="patients-success">Prefilled from a completed FDI chart procedure. Confirm the amount before issuing.</p>}</div></div>
      <form action={createInvoice} className="patient-form"><input type="hidden" name="practice_id" value={member.practice_id}/>
        <input type="hidden" name="source_surface_item_id" value={prefilledPatientId ? (params.source ?? "") : ""}/>
        <div><label>Patient *</label><select name="patient_id" required defaultValue={prefilledPatientId ?? ""}><option value="" disabled>Select patient</option>{(patients ?? []).map(p => <option key={p.id} value={p.id}>{p.full_name} · {p.patient_code ?? "No code"}</option>)}</select></div>
        <div><label>Invoice description *</label><input name="description" maxLength={300} defaultValue={params.description ?? ""} placeholder="e.g. Root canal treatment – tooth 46" required/></div>
        <div><label>Amount before GST (₹) *</label><input name="subtotal_rupees" inputMode="decimal" placeholder="e.g. 5000.00" required/></div>
        <div><label>GST (%)</label><input name="gst_percent" type="number" min="0" max="28" step="0.01" defaultValue="0" required/></div>
        <div><label>Due date</label><input name="due_date" type="date" min={todayIndia()}/></div>
        <div className="patient-wide"><button className="patient-submit" type="submit">Create and issue invoice</button></div>
      </form>
    </section>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Clinic invoices</h2><p>Latest 100 invoices · Receipts are recorded separately and cannot be edited here.</p></div></div>
      {(invoices ?? []).length ? <div className="clinical-note-list">{(invoices ?? []).map(invoice => {
        const outstanding = invoice.total_paise - invoice.paid_paise;
        const invoicePayments = paymentsByInvoice.get(invoice.id) ?? [];
        return <article className="clinical-note" key={invoice.id}>
          <div><strong>{invoice.invoice_number}</strong><span>{statusLabels[invoice.status] ?? invoice.status}</span></div>
          <p><b>Patient:</b> {patientNames.get(invoice.patient_id) ?? "Patient record"} · <b>Issued:</b> {invoice.issue_date}</p>
          <p><b>Description:</b> {invoice.description}</p>
          {invoice.source_surface_item_id && (() => {
            const context = chartContextByInvoice.get(invoice.id);
            if (!context) return <p><b>Clinical source:</b> Linked FDI chart details unavailable — verify the original chart record.</p>;
            const surface = context.surface_code === "WHOLE" ? "Whole tooth" : context.surface_code;
            const examination = context.examination_date
              ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" }).format(new Date(context.examination_date + "T00:00:00+05:30")) + (context.examination_title ? " · " + context.examination_title : "")
              : "Legacy / examination date unavailable";
            return <p><b>Clinical source:</b> FDI {context.fdi_code} · {surface} · {context.finding_code.replaceAll("_", " ")} · {examination}</p>;
          })()}
          <p><b>Subtotal:</b> {money(invoice.subtotal_paise)} · <b>GST:</b> {money(invoice.tax_paise)} · <b>Total:</b> {money(invoice.total_paise)}</p>
          <p><b>Paid:</b> {money(invoice.paid_paise)} · <b>Balance:</b> {money(outstanding)}{invoice.due_date ? ` · Due: ${invoice.due_date}` : ""}</p>
          {invoicePayments.length > 0 && <div className="billing-receipts"><b>Receipts</b>{invoicePayments.map(payment => <p key={payment.id}>{money(payment.amount_paise)} · {payment.method.replaceAll("_", " ")} · {new Date(payment.received_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{payment.reference ? ` · Ref: ${payment.reference}` : ""}</p>)}</div>}
          {canManage && outstanding > 0 && invoice.status !== "VOID" && <form action={recordInvoicePayment} className="billing-payment-form"><input type="hidden" name="practice_id" value={member.practice_id}/>
            <input type="hidden" name="invoice_id" value={invoice.id}/>
            <label>Receive payment (₹)<input name="amount_rupees" inputMode="decimal" placeholder={money(outstanding)} required/></label>
            <label>Method<select name="method" defaultValue="UPI"><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option></select></label>
            <label>Reference (optional)<input name="reference" maxLength={120} placeholder="UPI / transaction reference"/></label>
            <button className="patient-submit" type="submit">Record payment</button>
          </form>}
        </article>;
      })}</div> : <p className="patient-empty">No invoices yet. Create the first invoice above.</p>}
    </section>
    <p className="patients-footnote">This module records clinic invoices and receipts; it is not a GST-compliant tax invoice generator. Confirm GST applicability, invoice numbering, tax treatment and required invoice particulars with your accountant before issuing real patient invoices.</p>
  </main>;
}
