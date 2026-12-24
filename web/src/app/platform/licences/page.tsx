import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createLicensedClinic, resendClinicOwnerInvitation, updateClinicLicence } from "./actions";
import { formatLicenceDate, getLicenceTiming } from "@/lib/licence-dates";


export default async function PlatformLicencesPage({
  searchParams
}: {
  searchParams: Promise<{ created?: string; saved?: string; error?: string; warning?: string; sent?: string; linked?: string; inviteError?: string }>;
}) {
  const auth = await createClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error || !user?.email) redirect("/login");

  const admins = (process.env.POCKETDENTAL_PLATFORM_ADMIN_EMAILS ?? "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!admins.includes(user.email.toLowerCase())) {
    return <main className="patients-shell"><section className="patients-card">
      <p className="patients-eyebrow">PLATFORM ADMINISTRATION</p>
      <h1>Access restricted</h1>
      <p className="patients-subtitle">This account is not authorized to manage PocketDental PRO clinic licences.</p>
    </section></main>;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return <main className="patients-shell"><section className="patients-card">
      <p className="patients-eyebrow">PLATFORM CONFIGURATION</p><h1>Licence control is not configured</h1>
      <p className="patients-subtitle">Set the server-only SUPABASE_SERVICE_ROLE_KEY and POCKETDENTAL_PLATFORM_ADMIN_EMAILS environment variables before using this page.</p>
    </section></main>;
  }

  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  const loadLicences = async () => {
    try {
      const result = await admin.from("practice_licenses")
        .select("id, practice_id, plan_months, plan_days, status, starts_at, expires_at, practices(name)")
        .order("created_at", { ascending: false });
      if (result.error) {
        console.error("[PlatformLicences] Supabase licence query failed", {
          stage: "query-practice-licenses",
          code: result.error.code,
          message: result.error.message,
          details: result.error.details,
          hint: result.error.hint
        });
      }
      return result;
    } catch (error) {
      console.error("[PlatformLicences] Licence query threw an exception", {
        stage: "query-practice-licenses",
        message: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  };
  const [{ data: licences, error: licenceError }, { data: pendingInvitations, error: invitationError }, params] = await Promise.all([
    loadLicences(),
    admin.from("practice_invitations")
      .select("id, email, created_at, expires_at, practices(name)")
      .eq("role", "owner")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    searchParams
  ]);
  if (licenceError) throw new Error("Could not load clinic licences: " + licenceError.message);
  if (invitationError) throw new Error("Could not load pending owner invitations: " + invitationError.message);

  const rows = licences ?? [];
  const pendingOwnerInvitations = pendingInvitations ?? [];
  const now = new Date();
  const todayDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const active = rows.filter(row => row.status === "active" && !getLicenceTiming(row.expires_at, now, row.starts_at).isExpired && !getLicenceTiming(row.expires_at, now, row.starts_at).invalidExpiry && !getLicenceTiming(row.expires_at, now, row.starts_at).invalidStart && getLicenceTiming(row.expires_at, now, row.starts_at).daysUntilStart === null).length;
  const expired = rows.filter(row => row.status !== "suspended" && getLicenceTiming(row.expires_at, now, row.starts_at).isExpired).length;
  const suspended = rows.filter(row => row.status === "suspended").length;

  return <main className="patients-shell">
    <header className="patients-header"><div>
      <p className="patients-eyebrow">SVANAM SOFTS · POCKETDENTAL PRO</p>
      <h1>Clinic licence control</h1>
      <p className="patients-subtitle">Provision clinic owners, assign subscription periods and manage each clinic independently.</p>
    </div><span className="patients-count">{rows.length} clinics</span></header>

    {params.created && <div className="patients-success" role="status">Clinic created and licence assigned. If the owner was new to PocketDental, an invitation email was sent.</div>}
    {params.saved && <div className="patients-success" role="status">Clinic licence updated successfully.</div>}
    {params.error && <div className="patients-error" role="alert"><strong>Clinic creation failed.</strong><p>{params.error}</p><p>No further attempt is needed until this message is reviewed.</p></div>}
    {params.warning && <div className="patients-error" role="status"><strong>Clinic created; invitation pending.</strong><p>{params.warning}</p></div>}
    {params.inviteError && <div className="patients-error" role="alert"><strong>Invitation not sent.</strong><p>{params.inviteError}</p></div>}
    {params.sent && <div className="patients-success" role="status">Owner invitation email sent successfully.</div>}\n    {params.linked && <div className="patients-success" role="status">Existing verified account linked as clinic owner. No invitation email was needed. The owner can sign in with their existing password.</div>}

    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Create a clinic and assign its licence</h2>
        <p>Existing users are linked to the new clinic. New users receive an owner invitation and set their own password.</p></div></div>
      <form action={createLicensedClinic} className="team-edit-form">
        <label>Clinic name<input name="clinic_name" required minLength={2} maxLength={120} placeholder="e.g. ABC Dental Clinic"/></label>
        <label>Owner email<input name="owner_email" type="email" required maxLength={254} placeholder="doctor@example.com"/></label>
        <label>Licence start date<input type="date" name="starts_at" defaultValue={todayDate} required/></label>
        <label>Licence duration type<select name="plan_type" defaultValue="months">
          <option value="months">Fixed months</option><option value="days">Custom days</option>
        </select></label>
        <label>Licence duration (months)<select name="plan_months" defaultValue="12">
          <option value="3">3 months</option><option value="6">6 months</option>
          <option value="9">9 months</option><option value="12">12 months</option>
        </select></label>
        <label>Custom duration (days)<input type="number" name="custom_days" min="1" max="3650" step="1" placeholder="e.g. 15 or 18"/></label>
        <button className="patient-submit" type="submit">Create clinic &amp; activate licence</button>
      </form>
      <p className="settings-readonly">Choose the start date and either a 3, 6, 9 or 12-month term, or a custom duration from 1 to 3650 days. Expiry is calculated from the selected start date. No patient records are copied between clinics.</p>
      {pendingOwnerInvitations.length > 0 && <div className="clinical-note-list" style={{marginTop:18}}>
        <h3>Pending owner invitations</h3>
        <p className="settings-readonly">These clinics and licences are already created. This action checks whether the owner already has an account and links it when verified; otherwise it sends the invitation. It will not create another clinic or licence.</p>
        {pendingOwnerInvitations.map(invitation => {
          const practice = Array.isArray(invitation.practices) ? invitation.practices[0] : invitation.practices;
          const expired = new Date(invitation.expires_at).getTime() <= Date.now();
          return <article className="clinical-note" key={invitation.id}>
            <div className="team-member-head"><div><strong>{practice?.name ?? "Clinic"}</strong><span>{invitation.email}</span></div>
              <span className={expired ? "branch-inactive" : "branch-active"}>{expired ? "Invitation expired" : "Awaiting email"}</span>
            </div>
            <form action={resendClinicOwnerInvitation} className="team-edit-form">
              <input type="hidden" name="invitation_id" value={invitation.id}/>
              <button className="patient-submit" type="submit" disabled={expired}>Send owner invitation again</button>
            </form>
          </article>;
        })}
      </div>}
    </section>

    <section className="patients-card">
      <div className="patients-card-head"><div><h2>All clinic licences</h2><p>Renewals, suspensions and expiries are independent for every clinic.</p></div></div>
      <div className="stats-grid" style={{marginBottom:18}}>
        <article className="stat-card"><div className="stat-top">Active</div><div className="stat-value">{active}</div></article>
        <article className="stat-card"><div className="stat-top">Expired</div><div className="stat-value">{expired}</div></article>
        <article className="stat-card"><div className="stat-top">Suspended</div><div className="stat-value">{suspended}</div></article>
      </div>
      {rows.length ? <div className="clinical-note-list">{rows.map(row => {
        const practice = Array.isArray(row.practices) ? row.practices[0] : row.practices;
        const timing = getLicenceTiming(row.expires_at, now, row.starts_at);
        const isExpired = timing.isExpired || timing.invalidExpiry || timing.invalidStart;
        const state = row.status === "suspended" ? "Suspended" : timing.invalidExpiry || timing.invalidStart ? "Date unavailable" : timing.isExpired ? "Expired" : timing.daysUntilStart !== null ? "Scheduled" : "Active";
        return <article className="clinical-note" key={row.id}>
          <div className="team-member-head"><div><strong>{practice?.name ?? "Clinic"}</strong>
            <span>{row.plan_months ? row.plan_months + "-month licence" : row.plan_days ? row.plan_days + "-day custom licence" : "Legacy staging clinic"}</span></div>
            <span className={state === "Active" || state === "Scheduled" ? "branch-active" : "branch-inactive"}>{state}</span></div>
          <p><b>Starts:</b> {formatLicenceDate(row.starts_at, "Legacy (no recorded start date)")} · <b>Expires:</b> {formatLicenceDate(row.expires_at, "No expiry (legacy clinic)")}</p>
          <p><b>Term:</b> {row.plan_months ? row.plan_months + " calendar months" : row.plan_days ? row.plan_days + " days" : "Legacy · no expiry"}</p>
          <p><b>{timing.daysUntilStart !== null ? "Starts in:" : "Days remaining:"}</b> {timing.daysUntilStart !== null ? timing.daysUntilStart + " days" : timing.daysRemaining !== null ? timing.daysRemaining + " days" : timing.invalidExpiry || timing.invalidStart ? "Date unavailable" : timing.isExpired ? "Expired" : "No expiry"}</p>
          <form action={updateClinicLicence} className="team-edit-form">
            <input type="hidden" name="practice_id" value={row.practice_id}/>
            <label>New start date<input type="date" name="starts_at" defaultValue={row.expires_at && new Date(row.expires_at).getTime() > now.getTime() ? new Date(row.expires_at).toISOString().slice(0, 10) : todayDate} required/></label>
            <label>Term type<select name="plan_type" defaultValue={row.plan_days ? "days" : "months"}>
              <option value="months">Fixed months</option><option value="days">Custom days</option>
            </select></label>
            <label>Months<select name="plan_months" defaultValue={String(row.plan_months ?? 12)}>
              <option value="3">3 months</option><option value="6">6 months</option>
              <option value="9">9 months</option><option value="12">12 months</option>
            </select></label>
            <label>Custom days<input type="number" name="custom_days" min="1" max="3650" step="1" defaultValue={row.plan_days ?? ""} placeholder="e.g. 15 or 18"/></label>
            <button className="patient-submit" name="licence_action" value="renew">Renew</button>
            {row.status === "suspended"
              ? <button className="secondary-btn" name="licence_action" value="activate" disabled={isExpired}>Reactivate</button>
              : <button className="secondary-btn" name="licence_action" value="suspend">Suspend</button>}
          </form>
        </article>;
      })}</div> : <p className="patient-empty">No clinic licences have been created yet.</p>}
    </section>
    <p className="patients-footnote">Licence checks are enforced by PostgreSQL row-level security. Expired or suspended clinics lose access to tenant data; their stored records are not deleted. Existing staging clinics are grandfathered until you assign them a term licence.</p>
  </main>;
}
