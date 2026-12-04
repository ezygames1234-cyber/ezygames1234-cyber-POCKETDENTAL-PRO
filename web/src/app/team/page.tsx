import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateTeamMember } from "./actions";

const roleLabels: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  dentist: "Dentist",
  receptionist: "Receptionist",
  assistant: "Dental assistant",
  accountant: "Accountant"
};

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership) redirect("/setup/clinic");
  const canManage = ["owner", "admin"].includes(membership.role);
  const [{ data: members, error: membersError }, params] = await Promise.all([
    supabase.from("practice_members")
      .select("id, user_id, role, is_active, created_at")
      .eq("practice_id", membership.practice_id)
      .order("created_at", { ascending: true }),
    searchParams
  ]);

  if (membersError) throw new Error("Could not load clinic team. Please verify your team access migration.");
  const activeCount = (members ?? []).filter(member => member.is_active).length;

  return <main className="patients-shell">
    <header className="patients-header">
      <div>
        <Link href="/" className="patients-back">← Back to workspace</Link>
        <p className="patients-eyebrow">CLINIC MANAGEMENT</p>
        <h1>Team &amp; access</h1>
        <p className="patients-subtitle">Review clinic memberships and control staff roles and workspace access.</p>
      </div>
      <span className="patients-count">{activeCount} active members</span>
    </header>

    {params.saved && <div className="patients-success" role="status">Staff access updated successfully.</div>}

    <section className="patients-card">
      <div className="patients-card-head">
        <div><h2>Clinic team</h2><p>Only active owners and administrators can change staff roles or access.</p></div>
      </div>
      {(members ?? []).length ? <div className="clinical-note-list">
        {(members ?? []).map(member => {
          const isOwner = member.role === "owner";
          const isSelf = member.user_id === user.id;
          return <article className="clinical-note" key={member.id}>
            <div className="team-member-head">
              <div><strong>{roleLabels[member.role] ?? member.role}</strong><span>{isOwner ? "Protected clinic owner" : member.is_active ? "Active access" : "Access disabled"}</span></div>
              <span className={member.is_active ? "branch-active" : "branch-inactive"}>{member.is_active ? "Active" : "Disabled"}</span>
            </div>
            <p><b>Member ID:</b> {member.user_id.slice(0, 8).toUpperCase()} · <b>Added:</b> {new Date(member.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            {canManage && !isOwner && !isSelf && <form action={updateTeamMember} className="team-edit-form">
              <input type="hidden" name="member_id" value={member.id}/>
              <label>Role<select name="role" defaultValue={member.role}>
                <option value="admin" disabled={membership.role !== "owner"}>Administrator</option>
                <option value="dentist">Dentist</option>
                <option value="receptionist">Receptionist</option>
                <option value="assistant">Dental assistant</option>
                <option value="accountant">Accountant</option>
              </select></label>
              <label>Access<select name="active" defaultValue={String(member.is_active)}>
                <option value="true">Active</option>
                <option value="false">Disabled</option>
              </select></label>
              <button className="patient-submit" type="submit">Save changes</button>
            </form>}
            {isSelf && <p className="settings-readonly">Your own access is protected from changes on this page.</p>}
          </article>;
        })}
      </div> : <p className="patient-empty">No staff memberships found.</p>}
    </section>

    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Staff onboarding</h2><p>New staff accounts must be securely provisioned before they appear in this list.</p></div></div>
      <p className="team-onboarding-note">Staff invitation and account creation are not enabled yet. For now, this page manages roles and access for memberships already provisioned by the platform administrator. Do not share another staff member's login credentials.</p>
    </section>

    <p className="patients-footnote">Role changes are checked again inside a protected database function and recorded in the clinic audit log. Clinic ownership cannot be transferred or disabled from this screen.</p>
  </main>;
}
