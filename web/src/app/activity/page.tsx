import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ClipboardList } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { activityActor, activityLabel, formatActivityDate, type ClinicActivityItem } from "@/lib/activity";

export default async function ActivityPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: member, error: memberError } = await supabase.from("practice_members")
    .select("practice_id").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (memberError || !member) redirect("/setup/clinic");

  const [activityResult, memberRolesResult] = await Promise.all([
    (supabase as any).from("clinic_activity")
      .select("id, action, entity_type, entity_id, actor_user_id, created_at")
      .eq("practice_id", member.practice_id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("practice_members").select("user_id, role")
      .eq("practice_id", member.practice_id).eq("is_active", true),
  ]);

  const roleByUser = new Map<string, string>((memberRolesResult.data ?? []).map((row) => [row.user_id, row.role] as [string, string]));
  const activity: ClinicActivityItem[] = (activityResult.data ?? []).map((row: any) => ({
    id: row.id,
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    actor_user_id: row.actor_user_id,
    created_at: row.created_at,
    actor_role: row.actor_user_id ? roleByUser.get(row.actor_user_id) ?? "staff" : "staff",
  }));

  return <main className="patients-shell activity-page">
    <header className="patients-header">
      <div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC MANAGEMENT</p><h1>Activity history</h1><p className="patients-subtitle">Verified actions recorded in this clinic. Patient names, clinical notes and private audit details are not shown here.</p></div>
      <span className="patients-count">{activity.length} recent events</span>
    </header>
    {activityResult.error ? <div className="patients-warning" role="alert"><strong>Activity feed is not available yet.</strong><p>Apply migration 0039_clinic_activity_feed.sql to the staging Supabase database, then refresh this page.</p></div> : null}
    <section className="patients-card activity-history-card">
      <div className="patients-card-head"><div><h2>Clinic activity</h2><p>Newest first · India Standard Time · showing up to 100 events</p></div><Activity size={19}/></div>
      {activity.length ? <ol className="activity-history-list">{activity.map((item) => <li key={item.id}>
        <span className="activity-entry-icon"><Activity size={15}/></span>
        <div><strong>{activityLabel(item.action, item.entity_type)}</strong><span>{activityActor(item.actor_role)} · {formatActivityDate(item.created_at)}</span></div>
      </li>)}</ol> : !activityResult.error ? <div className="empty-state"><ClipboardList size={25}/><strong>No activity recorded yet</strong><span>When clinic actions are saved, they will appear in this timeline.</span></div> : null}
    </section>
  </main>;
}
