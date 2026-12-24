import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { addBranch, updateClinicName } from "./actions";
import { getActivePractice } from "@/lib/active-practice";

type SettingsPageProps = {
  searchParams: Promise<{ saved?: string }>;
};

function licenceDateLabel(value: string | null) {
  if (!value) return "No expiry (legacy clinic)";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(date);
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { membership } = await getActivePractice(supabase, user.id);
  if (!membership) redirect("/license-status");

  const [{ data: practice, error: practiceError }, { data: branches }, params] = await Promise.all([
    supabase.from("practices").select("id, name").eq("id", membership.practice_id).maybeSingle(),
    supabase.from("branches").select("id, name, address, phone, is_active, created_at").eq("practice_id", membership.practice_id).order("created_at"),
    searchParams
  ]);

  // practice_licenses intentionally denies direct reads to authenticated clinic users.
  // Use the server-only service role, scoped to the already-verified active membership.
  const serviceUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let licence: { plan_months: number | null; status: string; starts_at: string | null; expires_at: string | null } | null = null;
  let licenceUnavailable = false;
  if (!serviceUrl || !serviceKey) {
    licenceUnavailable = true;
  } else {
    const admin = createSupabaseClient(serviceUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data, error } = await admin.from("practice_licenses")
      .select("plan_months, status, starts_at, expires_at")
      .eq("practice_id", membership.practice_id)
      .maybeSingle();
    if (error) {
      console.error("[settings] clinic licence lookup failed", {
        code: error.code ?? "unknown",
        message: error.message ?? "No database error message"
      });
      licenceUnavailable = true;
    } else {
      licence = data;
    }
  }

  const now = Date.now();
  const expiryTime = licence?.expires_at ? new Date(licence.expires_at).getTime() : null;
  const isExpired = expiryTime !== null && (!Number.isFinite(expiryTime) || expiryTime <= now);
  const licenceState = !licence ? "Unavailable"
    : licence.status === "suspended" ? "Suspended"
    : isExpired ? "Expired"
    : "Active";
  const daysRemaining = expiryTime !== null && Number.isFinite(expiryTime) && expiryTime > now
    ? Math.ceil((expiryTime - now) / 86400000)
    : null;

  // A failed clinic-profile read must not send an existing member into the
  // clinic-onboarding redirect loop. Keep Settings reachable and explain the
  // profile-read problem in the page instead.
  const canManage = ["owner", "admin"].includes(membership.role);

  return (
    <main className="settings-shell">
      <header className="settings-top">
        <div>
          <Link href="/" className="settings-back">← Back to workspace</Link>
          <p className="settings-eyebrow">CLINIC MANAGEMENT</p>
          <h1>Clinic settings</h1>
          <p className="settings-subtitle">Manage your clinic identity, subscription and branch locations.</p>
        </div>
        <span className="settings-role">{membership.role.replaceAll("_", " ")}</span>
      </header>

      {params.saved && <div className="settings-success" role="status">{params.saved === "clinic" ? "Clinic profile saved successfully." : "New branch added successfully."}</div>}
      {practiceError || !practice ? <div className="settings-empty" role="status">Your clinic membership is active, but the clinic profile could not be loaded. Settings is available; clinic profile editing is temporarily unavailable. Please contact support if this message remains.</div> : null}

      <section className="settings-card" aria-labelledby="subscription-heading">
        <div className="settings-card-heading">
          <div><h2 id="subscription-heading">Clinic subscription</h2><p>Licence details for your currently selected clinic.</p></div>
          <span className={licenceState === "Active" ? "branch-active" : "branch-inactive"}>{licenceState}</span>
        </div>
        {licenceUnavailable ? <p className="settings-empty" role="status">Subscription details are temporarily unavailable. Please contact SVANAM SOFTS; no licence changes have been made.</p>
          : !licence ? <p className="settings-empty" role="status">No licence record was found for this clinic. Please contact SVANAM SOFTS.</p>
          : <div className="branch-list">
            <article className="branch-item">
              <div className="branch-detail">
                <strong>{licence.plan_months ? licence.plan_months + "-month licence" : "Legacy clinic licence"}</strong>
                <span>Starts: {licenceDateLabel(licence.starts_at)}</span>
                <span>Expires: {licence.expires_at ? licenceDateLabel(licence.expires_at) : "No expiry (legacy clinic)"}</span>
              </div>
              <div className="branch-detail" style={{textAlign:"right"}}>
                {daysRemaining !== null
                  ? <><strong style={{fontSize:"1.5rem"}}>{daysRemaining}</strong><span>days remaining</span></>
                  : <><strong>{licence.expires_at ? (isExpired ? "0 days" : "—") : "No expiry"}</strong><span>{licence.expires_at ? "Remaining" : "Legacy licence"}</span></>}
              </div>
            </article>
          </div>}
        <p className="settings-readonly">Subscription renewals, suspensions and licence changes are managed centrally by SVANAM SOFTS. Contact your platform administrator for renewal or access assistance. This page is read-only.</p>
      </section>

      {practice && <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Clinic profile</h2><p>Your clinic's name shown across the workspace.</p></div><span className="settings-symbol">✚</span></div>
        <form action={updateClinicName} className="settings-form">
          <label htmlFor="clinic-name">Clinic name</label>
          <input id="clinic-name" name="name" defaultValue={practice.name} maxLength={120} required disabled={!canManage}/>
          {canManage ? <button className="settings-primary" type="submit">Save clinic profile</button> : <p className="settings-readonly">Only clinic owners and administrators can edit this profile.</p>}
        </form>
      </section>}

      <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Branches</h2><p>Clinic locations registered under this practice.</p></div><span className="branch-count">{branches?.length ?? 0} locations</span></div>
        <div className="branch-list">
          {(branches ?? []).map(branch => <article className="branch-item" key={branch.id}>
            <div className="branch-mark">⌖</div>
            <div className="branch-detail"><strong>{branch.name}</strong><span>{branch.address || "Address not added"}</span><span>{branch.phone || "Phone not added"}</span></div>
            <span className={branch.is_active ? "branch-active" : "branch-inactive"}>{branch.is_active ? "Active" : "Inactive"}</span>
          </article>)}
          {!branches?.length && <p className="settings-empty">No branches have been added yet.</p>}
        </div>
      </section>

      {canManage && practice && <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Add a branch</h2><p>Register another clinic location. You can add details now or later.</p></div></div>
        <form action={addBranch} className="settings-form branch-form">
          <div><label htmlFor="branch-name">Branch name *</label><input id="branch-name" name="name" placeholder="e.g. Main clinic" maxLength={100} required/></div>
          <div><label htmlFor="branch-phone">Phone</label><input id="branch-phone" name="phone" type="tel" placeholder="Clinic contact number" maxLength={30}/></div>
          <div className="branch-address"><label htmlFor="branch-address">Address</label><input id="branch-address" name="address" placeholder="Street, area, city" maxLength={250}/></div>
          <button className="settings-primary" type="submit">Add branch</button>
        </form>
      </section>}

      <p className="settings-footnote">Changes are restricted to your authenticated clinic membership. This page does not allow changing staff roles or transferring clinic ownership.</p>
    </main>
  );
}
