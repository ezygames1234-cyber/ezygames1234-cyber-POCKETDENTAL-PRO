import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { recordInvoicePayment } from "./actions";
import { getActivePractice } from "@/lib/active-practice";
import InvoiceComposer from "./invoice-composer";
import InvoiceDocumentActions from "./invoice-document-actions";
import InvoiceHistory from "./invoice-history";

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const patientTabPalette = [
  { background: "#E0F2FE", border: "#0284C7", text: "#075985" },
  { background: "#FCE7F3", border: "#DB2777", text: "#9D174D" },
  { background: "#DCFCE7", border: "#16A34A", text: "#166534" },
  { background: "#FEF3C7", border: "#D97706", text: "#92400E" },
  { background: "#EDE9FE", border: "#7C3AED", text: "#5B21B6" },
  { background: "#FFE4E6", border: "#E11D48", text: "#9F1239" },
  { background: "#CCFBF1", border: "#0D9488", text: "#115E59" },
  { background: "#E2E8F0", border: "#64748B", text: "#334155" }
];
const patientTabColor = (patientId: string) => {
  let hash = 0;
  for (let index = 0; index < patientId.length; index++) hash = (hash * 31 + patientId.charCodeAt(index)) >>> 0;
  return patientTabPalette[hash % patientTabPalette.length];
};
const statusLabels: Record<string, string> = { ISSUED: "Issued", PARTIALLY_PAID: "Partially paid", PAID: "Paid", VOID: "Void" };
const todayIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const invoiceDescriptions = [
  "Consultation and clinical examination",
  "New patient registration and dental examination",
  "Follow-up consultation",
  "Emergency consultation",
  "Second opinion consultation",
  "Comprehensive oral examination",
  "Intraoral examination",
  "Extraoral examination",
  "Treatment planning and estimate",
  "OPG interpretation",
  "Dental X-ray – IOPA",
  "Dental X-ray – bitewing",
  "Dental X-ray – occlusal view",
  "OPG (panoramic radiograph)",
  "CBCT scan review",
  "Intraoral photographs",
  "Digital scan / intraoral scan",
  "Study models / diagnostic casts",
  "Oral hygiene instruction",
  "Scaling and polishing",
  "Full mouth scaling",
  "Ultrasonic scaling",
  "Subgingival scaling",
  "Root planing / periodontal debridement",
  "Periodontal maintenance",
  "Gingival irrigation",
  "Fluoride application",
  "Topical fluoride varnish",
  "Pit and fissure sealant",
  "Desensitisation treatment",
  "Bleeding gum treatment",
  "Caries risk assessment",
  "Composite filling – anterior",
  "Composite filling – posterior",
  "Composite restoration – one surface",
  "Composite restoration – two surfaces",
  "Composite restoration – three or more surfaces",
  "Tooth-coloured filling",
  "Glass ionomer cement (GIC) filling",
  "High-viscosity GIC restoration",
  "Amalgam filling",
  "Temporary filling",
  "Temporary restoration",
  "Replacement of old restoration",
  "Core build-up",
  "Inlay",
  "Onlay",
  "Indirect restoration",
  "Indirect pulp capping",
  "Direct pulp capping",
  "Pulpotomy",
  "Pulpectomy",
  "Root canal treatment (RCT) – anterior",
  "Root canal treatment (RCT) – premolar",
  "Root canal treatment (RCT) – molar",
  "Single-sitting root canal treatment",
  "Multi-sitting root canal treatment",
  "Re-root canal treatment (Re-RCT)",
  "RCT dressing / intracanal medication",
  "Post and core",
  "Fibre post placement",
  "Metal post placement",
  "Apicoectomy",
  "Hemisection / root resection",
  "Crown preparation",
  "Temporary crown",
  "Metal crown",
  "Porcelain fused to metal (PFM) crown",
  "Zirconia crown",
  "E-max / all-ceramic crown",
  "Full ceramic crown",
  "Full metal crown",
  "Crown cementation",
  "Crown recementation",
  "Crown removal",
  "Fixed dental bridge",
  "Bridge preparation",
  "Bridge cementation",
  "Maryland bridge",
  "Veneer – composite",
  "Veneer – ceramic",
  "Laminates",
  "Smile makeover / smile design",
  "Diastema closure",
  "Tooth reshaping / recontouring",
  "Teeth whitening / bleaching – in-office",
  "Teeth whitening – take-home kit",
  "Internal bleaching of non-vital tooth",
  "Simple tooth extraction",
  "Difficult tooth extraction",
  "Surgical tooth extraction",
  "Impacted tooth removal",
  "Wisdom tooth extraction",
  "Surgical removal of impacted third molar",
  "Retained root removal",
  "Root stump removal",
  "Extraction of deciduous tooth",
  "Alveoloplasty",
  "Pre-prosthetic surgery",
  "Incision and drainage of dental abscess",
  "Abscess drainage and dressing",
  "Operculectomy",
  "Frenectomy",
  "Frenotomy",
  "Gingivectomy",
  "Gingivoplasty",
  "Flap surgery",
  "Periodontal flap debridement",
  "Bone grafting – periodontal",
  "Guided tissue regeneration",
  "Crown lengthening",
  "Treatment of periodontal abscess",
  "Management of mobile tooth",
  "Tooth splinting",
  "Occlusal adjustment",
  "Night guard / occlusal splint",
  "TMJ evaluation",
  "TMJ pain management",
  "Complete denture – upper",
  "Complete denture – lower",
  "Complete denture – upper and lower",
  "Immediate denture",
  "Temporary / interim denture",
  "Acrylic removable partial denture",
  "Cast partial denture",
  "Flexible denture",
  "Single tooth replacement denture",
  "Denture adjustment",
  "Denture relining",
  "Denture rebasing",
  "Denture repair",
  "Denture tooth replacement",
  "Denture insertion and instructions",
  "Implant consultation and planning",
  "Dental implant placement",
  "Implant second-stage surgery",
  "Implant uncovering",
  "Implant abutment placement",
  "Implant-supported crown",
  "Implant-supported bridge",
  "Implant-supported overdenture",
  "Bone grafting for implant",
  "Sinus lift procedure",
  "Implant maintenance",
  "Orthodontic consultation",
  "Orthodontic records and analysis",
  "Fixed orthodontic treatment – metal braces",
  "Fixed orthodontic treatment – ceramic braces",
  "Self-ligating braces",
  "Clear aligner treatment",
  "Orthodontic adjustment / activation",
  "Wire change",
  "Bracket rebonding",
  "Bracket replacement",
  "Orthodontic appliance removal",
  "Retainer – fixed",
  "Retainer – removable",
  "Retainer delivery",
  "Space maintainer",
  "Habit-breaking appliance",
  "Myofunctional appliance",
  "Orthodontic emergency visit",
  "Paediatric dental consultation",
  "Pit and fissure sealant – child",
  "Fluoride treatment – child",
  "Paediatric composite restoration",
  "Paediatric GIC restoration",
  "Stainless steel crown",
  "Strip crown",
  "Pulpotomy – primary tooth",
  "Pulpectomy – primary tooth",
  "Space maintainer – fixed",
  "Space maintainer – removable",
  "Paediatric tooth extraction",
  "Preventive resin restoration",
  "Dental trauma assessment",
  "Management of fractured tooth",
  "Management of avulsed tooth",
  "Management of luxated tooth",
  "Dental splint for trauma",
  "Oral ulcer evaluation",
  "Oral lesion evaluation",
  "Oral biopsy",
  "Incisional biopsy",
  "Excisional biopsy",
  "Cyst enucleation",
  "Cyst decompression",
  "Minor oral surgery",
  "Suturing / suture removal",
  "Post-operative review",
  "Dry socket management",
  "Orofacial pain evaluation",
  "Oral cancer screening",
  "Pre-radiotherapy dental clearance",
  "Pre-operative dental clearance",
  "Medical dental fitness evaluation",
  "Local anaesthesia administration",
  "Sedation service",
  "Hospital / operating theatre dental procedure",
  "Emergency pain management",
  "Emergency dressing",
  "Emergency pulp extirpation",
  "Dental abscess evaluation",
  "Post-extraction review",
  "Post-RCT review",
  "Post-operative dressing",
  "Prescription and clinical advice",
  "Dental certificate / report",
  "Referral and specialist consultation",
  "Laboratory charges – dental",
  "Dental laboratory fabrication – crown",
  "Dental laboratory fabrication – bridge",
  "Dental laboratory fabrication – denture",
  "Dental laboratory fabrication – orthodontic appliance",
  "Dental laboratory repair",
  "Consumables / material charges",
  "Other dental treatment (custom description)"
];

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

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ created?: string; payment?: string; patient?: string; description?: string; source?: string; duplicate?: string; practice?: string; page?: string }> }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [{ membership: member }, params] = await Promise.all([getActivePractice(supabase, user.id), searchParams]);
  if (!member) redirect("/license-status");
  const patientPractice = params.patient
    ? await supabase.from("patients").select("practice_id").eq("id", params.patient).eq("practice_id", member.practice_id).is("archived_at", null).maybeSingle()
    : { data: null, error: null };
  if (patientPractice.error) {
    console.error("[Billing] Patient clinic prefill lookup failed", {
      code: patientPractice.error.code, message: patientPractice.error.message
    });
    throw new Error("Patient clinic could not be verified. Please reopen billing and select the clinic.");
  }
  const prefilledPatientId = patientPractice.data ? params.patient : undefined;
  const pageSize = 20;
  const requestedPage = /^\d+$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const [{ data: patients }, invoiceResult, { data: treatmentPlans }, { data: billingTotals, error: totalsError }] = await Promise.all([
    supabase.from("patients").select("id, full_name, patient_code").eq("practice_id", member.practice_id).is("archived_at", null).order("full_name"),
    supabase.from("invoices").select("id, patient_id, source_surface_item_id, invoice_number, description, items_json, subtotal_paise, tax_paise, total_paise, paid_paise, status, issue_date, due_date, created_at", { count: "exact" }).eq("practice_id", member.practice_id).order("created_at", { ascending: false }).range((requestedPage - 1) * pageSize, requestedPage * pageSize - 1),
    supabase.from("treatment_plans").select("id, patient_id, title, procedure_name, fdi_code, unit_fee_paise, gst_bps, status").eq("practice_id", member.practice_id).order("created_at", { ascending: false }).limit(500),
    supabase.rpc("get_billing_summary", { target_practice_id: member.practice_id })
  ]);
  if (totalsError || !billingTotals) {
    console.error("[Billing] Clinic billing summary could not be loaded", { code: totalsError?.code, message: totalsError?.message });
    throw new Error("Clinic-wide billing totals could not be verified. Please retry.");
  }
  if (invoiceResult.error) {
    console.error("[Billing] Invoice page could not be loaded", { code: invoiceResult.error.code, message: invoiceResult.error.message });
    throw new Error("Invoice history could not be loaded. Please retry.");
  }
  const invoices = invoiceResult.data ?? [];
  const invoiceCount = invoiceResult.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(invoiceCount / pageSize));
  if (requestedPage > pageCount) redirect(`/billing?page=${pageCount}${prefilledPatientId ? `&patient=${encodeURIComponent(prefilledPatientId)}` : ""}`);
  const currentPage = requestedPage;
  const invoiceIds = invoices.map(invoice => invoice.id);
  const { data: payments, error: paymentsError } = invoiceIds.length
    ? await supabase.from("invoice_payments").select("id, invoice_id, amount_paise, method, reference, received_at").eq("practice_id", member.practice_id).in("invoice_id", invoiceIds).order("received_at", { ascending: false })
    : { data: [], error: null };
  if (paymentsError) {
    console.error("[Billing] Invoice receipts could not be loaded", { code: paymentsError.code, message: paymentsError.message });
    throw new Error("Payment receipts could not be loaded. Please retry.");
  }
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
  const paymentsByInvoice = new Map<string, typeof payments>();
  for (const payment of payments ?? []) paymentsByInvoice.set(payment.invoice_id, [...(paymentsByInvoice.get(payment.invoice_id) ?? []), payment]);
  const canManage = ["owner", "admin", "receptionist", "accountant"].includes(member.role);
  const totalOutstanding = Number(billingTotals.outstanding_paise ?? 0);
  const totalCollected = Number(billingTotals.collected_paise ?? 0);
  const outstandingCount = Number(billingTotals.outstanding_count ?? 0);

  return <main className="patients-shell">
    <header className="patients-header"><div><Link href={prefilledPatientId ? `/patients/${prefilledPatientId}` : "/"} className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Billing &amp; payments</h1><p className="patients-subtitle">Create patient invoices, receive payments and track outstanding balances.</p><p className="patients-subtitle">Active clinic workspace</p></div><span className="patients-count">{outstandingCount} outstanding bills</span></header>
    {params.created && <div className="patients-success" role="status">Invoice issued successfully.</div>}
    {params.payment && <div className="patients-success" role="status">Payment recorded and invoice balance updated.</div>}
    {params.duplicate && <div className="patients-success" role="status">An invoice has already been created for this completed FDI chart item. Check the invoice list below.</div>}
    <div className="stats-grid stats-grid-three billing-stats">
      <article className="stat-card"><div className="stat-top"><span>Total collected</span></div><div className="stat-value">{money(totalCollected)}</div><div className="stat-foot">Across all clinic invoices</div></article>
      <article className="stat-card"><div className="stat-top"><span>Outstanding balance</span></div><div className="stat-value">{money(totalOutstanding)}</div><div className="stat-foot">All unpaid balances; excludes void invoices</div></article>
      <article className="stat-card"><div className="stat-top"><span>Invoices</span></div><div className="stat-value">{invoiceCount}</div><div className="stat-foot">All clinic invoices</div></article>
    </div>
    {canManage && <InvoiceComposer practiceId={member.practice_id} patients={(patients ?? []).map(p => ({ id: p.id, full_name: p.full_name, patient_code: p.patient_code }))} plans={(treatmentPlans ?? []).map(p => ({ id: p.id, patient_id: p.patient_id, title: p.title, procedure_name: p.procedure_name, fdi_code: p.fdi_code, unit_fee_paise: p.unit_fee_paise, gst_bps: p.gst_bps, status: p.status }))} prefilledPatientId={prefilledPatientId} sourceSurfaceItemId={prefilledPatientId ? (params.source ?? "") : ""} initialDescription={params.description} dueDateMin={todayIndia()}/>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Outstanding Bills</h2><p>Unpaid and partially paid invoices on this page. Use the page controls below to review every clinic invoice.</p></div></div>
      {(invoices ?? []).some(invoice => invoice.status !== "VOID" && invoice.total_paise > invoice.paid_paise) ? <div className="clinical-note-list">{(invoices ?? []).filter(invoice => invoice.status !== "VOID" && invoice.total_paise > invoice.paid_paise).map(invoice => {
        const outstanding = invoice.total_paise - invoice.paid_paise;
        const invoicePayments = paymentsByInvoice.get(invoice.id) ?? [];
        const invoiceItems = Array.isArray(invoice.items_json) ? invoice.items_json as Array<{description:string;amount_paise:number}> : [];
        const patientName = patientNames.get(invoice.patient_id) ?? "Patient record";
        const patientColor = patientTabColor(invoice.patient_id);
        return <article className="clinical-note" key={invoice.id} style={{ borderLeft: `6px solid ${patientColor.border}`, backgroundColor: patientColor.background }}>
          <div><strong>{invoice.invoice_number}</strong><span>{statusLabels[invoice.status] ?? invoice.status}</span></div>
          <p><b>Patient:</b> <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "999px", backgroundColor: patientColor.border, color: "#FFFFFF", fontWeight: 700 }}>{patientName}</span> · <b>Issued:</b> {invoice.issue_date}</p>
          <p><b>Description:</b> {invoice.description}</p>
          {invoiceItems.length > 0 && <div className="billing-receipts"><b>Invoice items</b>{invoiceItems.map((item, index) => <p key={index}>{item.description} · {money(item.amount_paise)}</p>)}</div>}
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
          <InvoiceDocumentActions clinicName="POCKETDENTAL PRO" patientName={patientNames.get(invoice.patient_id) ?? "Patient"} invoiceNumber={invoice.invoice_number} issueDate={invoice.issue_date} description={invoice.description} items={(Array.isArray(invoice.items_json) ? invoice.items_json : []).map((item: {description:string;amount_paise:number}) => ({description:item.description,amountPaise:item.amount_paise}))} subtotalPaise={invoice.subtotal_paise} taxPaise={invoice.tax_paise} totalPaise={invoice.total_paise} paidPaise={invoice.paid_paise} dueDate={invoice.due_date}/>
          <p className="billing-developer-credit">Developer: <b>SVANAM SOFTS</b> · <a href="https://www.svanamsofts.com" target="_blank" rel="noreferrer">www.svanamsofts.com</a></p>
          {invoicePayments.length > 0 && <div className="billing-receipts"><b>Receipts</b>{invoicePayments.map(payment => <p key={payment.id}>{money(payment.amount_paise)} · {payment.method.replaceAll("_", " ")} · {new Date(payment.received_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{payment.reference ? ` · Ref: ${payment.reference}` : ""}</p>)}</div>}
          {canManage && outstanding > 0 && invoice.status !== "VOID" && <form action={recordInvoicePayment} className="billing-payment-form"><input type="hidden" name="practice_id" value={member.practice_id}/>
            <input type="hidden" name="invoice_id" value={invoice.id}/>
            <label>Receive payment (₹)<input name="amount_rupees" inputMode="decimal" placeholder={money(outstanding)} required/></label>
            <label>Method<select name="method" defaultValue="UPI"><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option></select></label>
            <label>Reference (optional)<input name="reference" maxLength={120} placeholder="UPI / transaction reference"/></label>
            <button className="patient-submit" type="submit">Record payment</button>
          </form>}
        </article>;
      })}</div> : <p className="patient-empty">No outstanding bills on this page. Check other invoice pages for earlier records.</p>}
    </section>
    <InvoiceHistory invoices={invoices.filter(invoice => invoice.status === "PAID" || (invoice.total_paise > 0 && invoice.paid_paise >= invoice.total_paise)).map(invoice => ({ id: invoice.id, issueDate: invoice.issue_date, amountPaidPaise: invoice.paid_paise }))} />
    <nav className="patients-card billing-pagination" aria-label="Invoice pages"><span>Page {currentPage} of {pageCount} · {invoiceCount} invoices</span><div>{currentPage > 1 && <Link className="patient-secondary" href={`/billing?page=${currentPage - 1}${prefilledPatientId ? `&patient=${encodeURIComponent(prefilledPatientId)}` : ""}`}>Previous</Link>}{currentPage < pageCount && <Link className="patient-secondary" href={`/billing?page=${currentPage + 1}${prefilledPatientId ? `&patient=${encodeURIComponent(prefilledPatientId)}` : ""}`}>Next</Link>}</div></nav>
    <p className="patients-footnote">This module records clinic invoices and receipts; it is not a GST-compliant tax invoice generator. Confirm GST applicability, invoice numbering, tax treatment and required invoice particulars with your accountant before issuing real patient invoices.</p>
  </main>;
}
