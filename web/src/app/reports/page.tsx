import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DesktopReportsPage from "./desktop-page";

type Period = "7d" | "30d" | "90d";
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(paise / 100);

function indiaDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
}
function periodStart(period: Period) {
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  const now = new Date();
  const today = indiaDate(now);
  const start = new Date(`${today}T00:00:00+05:30`);
  start.setDate(start.getDate() - (days - 1));
  return { date: indiaDate(start), iso: start.toISOString(), days };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopReportsPage />;
  const params = await searchParams;
  const period: Period = params.period === "7d" || params.period === "90d" ? params.period : "30d";
  const range = periodStart(period);
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: member, error: memberError } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (memberError || !member) redirect("/setup/clinic");

  const [patientsResult, appointmentsResult, invoicesResult, paymentsResult] = await Promise.all([
    supabase.from("patients").select("id, created_at").eq("practice_id", member.practice_id)
      .is("archived_at", null).gte("created_at", range.iso).order("created_at", { ascending: false }).limit(2000),
    supabase.from("appointments").select("id, starts_at, status").eq("practice_id", member.practice_id)
      .gte("starts_at", range.iso).order("starts_at", { ascending: false }).limit(3000),
    supabase.from("invoices").select("id, invoice_number, issue_date, total_paise, paid_paise, status")
      .eq("practice_id", member.practice_id).gte("issue_date", range.date).neq("status", "VOID")
      .order("issue_date", { ascending: false }).limit(2000),
    supabase.from("invoice_payments").select("id, amount_paise, method, received_at")
      .eq("practice_id", member.practice_id).gte("received_at", range.iso)
      .order("received_at", { ascending: false }).limit(3000)
  ]);

  const queryErrors = [
    ["Patients", patientsResult.error], ["Appointments", appointmentsResult.error],
    ["Invoices", invoicesResult.error], ["Payments", paymentsResult.error]
  ].filter((entry): entry is [string, NonNullable<typeof entry[1]>] => Boolean(entry[1]));
  const patients = patientsResult.data ?? [];
  const appointments = appointmentsResult.data ?? [];
  const invoices = invoicesResult.data ?? [];
  const payments = paymentsResult.data ?? [];
  const collected = payments.reduce((sum, payment) => sum + Number(payment.amount_paise), 0);
  const invoiced = invoices.reduce((sum, invoice) => sum + Number(invoice.total_paise), 0);
  const outstanding = invoices.reduce((sum, invoice) => sum + Number(invoice.total_paise) - Number(invoice.paid_paise), 0);
  const completed = appointments.filter(item => item.status === "completed").length;
  const cancelled = appointments.filter(item => item.status === "cancelled").length;
  const noShow = appointments.filter(item => item.status === "no_show").length;
  const scheduled = appointments.filter(item => item.status === "scheduled").length;
  const methods = new Map<string, number>();
  for (const payment of payments) methods.set(payment.method, (methods.get(payment.method) ?? 0) + Number(payment.amount_paise));
  const daily = new Map<string, number>();
  for (const payment of payments) {
    const day = indiaDate(new Date(payment.received_at));
    daily.set(day, (daily.get(day) ?? 0) + Number(payment.amount_paise));
  }
  const dailyRows = Array.from(daily.entries()).sort((a,b) => b[0].localeCompare(a[0])).slice(0, 10);
  const maxDaily = Math.max(1, ...dailyRows.map(row => row[1]));
  const periodLabel = period === "7d" ? "Last 7 days" : period === "90d" ? "Last 90 days" : "Last 30 days";

  return <main className="patients-shell">
    <header className="patients-header">
      <div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC MANAGEMENT</p><h1>Reports &amp; performance</h1><p className="patients-subtitle">A live summary of saved clinic activity. Figures are based on the selected period.</p></div>
      <span className="patients-count">{periodLabel}</span>
    </header>
    <nav className="report-period-nav" aria-label="Report period">
      <Link href="/reports?period=7d" aria-current={period === "7d" ? "page" : undefined}>7 days</Link>
      <Link href="/reports?period=30d" aria-current={period === "30d" ? "page" : undefined}>30 days</Link>
      <Link href="/reports?period=90d" aria-current={period === "90d" ? "page" : undefined}>90 days</Link>
    </nav>
    {queryErrors.length > 0 && <div className="patients-warning" role="alert"><strong>Some report data could not be loaded.</strong><p>The affected figures may be incomplete. Technical details for troubleshooting:</p><ul>{queryErrors.map(([name, error]) => <li key={name}><strong>{name}:</strong> {typeof error === "string" ? error : error.message} <span>({typeof error === "string" ? "no error code" : error.code ?? "no error code"})</span></li>)}</ul></div>}
    <div className="stats-grid stats-grid-three billing-stats">
      <article className="stat-card"><div className="stat-top"><span>New patients</span></div><div className="stat-value">{patients.length}</div><div className="stat-foot">{periodLabel.toLowerCase()}</div></article>
      <article className="stat-card"><div className="stat-top"><span>Appointments</span></div><div className="stat-value">{appointments.length}</div><div className="stat-foot">{completed} completed · {noShow} no-show</div></article>
      <article className="stat-card"><div className="stat-top"><span>Payments collected</span></div><div className="stat-value">{money(collected)}</div><div className="stat-foot">Receipts received in period</div></article>
    </div>
    <div className="stats-grid stats-grid-three billing-stats">
      <article className="stat-card"><div className="stat-top"><span>Invoices issued</span></div><div className="stat-value">{invoices.length}</div><div className="stat-foot">{money(invoiced)} total value</div></article>
      <article className="stat-card"><div className="stat-top"><span>Outstanding on period invoices</span></div><div className="stat-value">{money(outstanding)}</div><div className="stat-foot">Excludes void invoices</div></article>
      <article className="stat-card"><div className="stat-top"><span>Appointment completion</span></div><div className="stat-value">{appointments.length ? Math.round(completed / appointments.length * 100) : 0}%</div><div className="stat-foot">{scheduled} scheduled · {cancelled} cancelled</div></article>
    </div>
    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Collection trend</h2><p>Daily receipts, newest first · India time</p></div></div>
      {dailyRows.length ? <div className="report-bars">{dailyRows.map(([day, amount]) => <div className="report-bar-row" key={day}><span>{day}</span><div className="report-bar-track"><div className="report-bar-fill" style={{ width: `${Math.max(2, amount / maxDaily * 100)}%` }}/></div><strong>{money(amount)}</strong></div>)}</div> : <p className="patient-empty">No receipts were recorded during this period.</p>}
    </section>
    <div className="content-grid report-detail-grid">
      <section className="patients-card">
        <div className="patients-card-head"><div><h2>Appointment outcomes</h2><p>Appointments starting in this period</p></div></div>
        <div className="report-breakdown">
          {[
            ["Completed", completed], ["Scheduled", scheduled],
            ["Cancelled", cancelled], ["No-show", noShow],
            ["Other / in progress", Math.max(0, appointments.length - completed - scheduled - cancelled - noShow)]
          ].map(([label, value]) => <div className="report-breakdown-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
      </section>
      <section className="patients-card">
        <div className="patients-card-head"><div><h2>Payment methods</h2><p>Receipts recorded in this period</p></div></div>
        {methods.size ? <div className="report-breakdown">{Array.from(methods.entries()).sort((a,b) => b[1]-a[1]).map(([method, amount]) => <div className="report-breakdown-row" key={method}><span>{method.replaceAll("_", " ")}</span><strong>{money(amount)}</strong></div>)}</div> : <p className="patient-empty">No payments recorded during this period.</p>}
      </section>
    </div>
    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Recent invoices</h2><p>Invoices issued during {periodLabel.toLowerCase()}</p></div><Link className="text-btn" href="/billing">Open billing →</Link></div>
      {invoices.length ? <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Invoice</th><th>Issue date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>{invoices.slice(0, 20).map(invoice => <tr key={invoice.id}><td>{invoice.invoice_number}</td><td>{invoice.issue_date}</td><td>{money(invoice.total_paise)}</td><td>{money(invoice.paid_paise)}</td><td>{money(invoice.total_paise - invoice.paid_paise)}</td><td>{invoice.status.replaceAll("_", " ")}</td></tr>)}</tbody></table></div> : <p className="patient-empty">No invoices were issued during this period.</p>}
    </section>
    <p className="patients-footnote">Reports use the latest records returned by the clinic database and are intended for operational review, not statutory accounting or audited financial statements. Lists are capped to protect page performance.</p>
  </main>;
}
