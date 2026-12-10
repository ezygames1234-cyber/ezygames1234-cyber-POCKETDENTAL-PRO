import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addBranch, updateClinicName } from "./actions";
import DesktopSettingsPage from "./desktop-page";

type SettingsPageProps = {
  searchParams: Promise<{ saved?: string }>;
};

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopSettingsPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  // Keep membership lookup consistent with the dashboard. The dashboard already
  // confirms this signed-in user has an active clinic membership.
  const { data: memberships, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1);

  if (membershipError || !memberships?.length) redirect("/setup/clinic");
  const membership = memberships[0];

  const [{ data: practice, error: practiceError }, { data: branches }, params] = await Promise.all([
    supabase.from("practices").select("id, name").eq("id", membership.practice_id).maybeSingle(),
    supabase.from("branches").select("id, name, address, phone, is_active, created_at").eq("practice_id", membership.practice_id).order("created_at"),
    searchParams
  ]);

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
          <p className="settings-subtitle">Manage your clinic identity and branch locations.</p>
        </div>
        <span className="settings-role">{membership.role.replaceAll("_", " ")}</span>
      </header>

      {params.saved && <div className="settings-success" role="status">{params.saved === "clinic" ? "Clinic profile saved successfully." : "New branch added successfully."}</div>}
      {practiceError || !practice ? <div className="settings-empty" role="status">Your clinic membership is active, but the clinic profile could not be loaded. Settings is available; clinic profile editing is temporarily unavailable. Please contact support if this message remains.</div> : null}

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
