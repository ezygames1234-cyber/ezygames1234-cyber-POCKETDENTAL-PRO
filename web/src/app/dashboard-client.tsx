"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Activity, CalendarDays, ChevronDown, CircleHelp, ClipboardList, CreditCard, LogOut,
  FileBarChart, FlaskConical, LayoutDashboard, Menu, Package, Plus, Search,
  Settings, ShieldCheck, Smile, Users, Wallet, Bell, ArrowUpRight,
  X
} from "lucide-react";

const nav = [
  { label: "Workspace", items: [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Appointments", icon: CalendarDays },
    { name: "Patients", icon: Users },
    { name: "Dental chart", icon: Smile },
    { name: "Treatment plans", icon: ClipboardList }
  ]},
  { label: "Clinic operations", items: [
    { name: "Clinical records", icon: ClipboardList },
    { name: "Billing & payments", icon: CreditCard },
    { name: "Laboratory", icon: FlaskConical },
    { name: "Inventory", icon: Package }
  ]},
  { label: "Management", items: [
    { name: "Reports", icon: FileBarChart },
    { name: "Team & access", icon: ShieldCheck },
    { name: "Settings", icon: Settings }
  ]}
];

type Appointment = {
  id: string;
  startsAt: string;
  status: string;
  reason: string | null;
  patientName: string;
};

type DashboardProps = {
  userEmail: string;
  role: string;
  clinicName: string;
  branchName: string;
  patientCount: number;
  appointmentCount: number;
  teamCount: number;
  appointments: Appointment[];
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\\b\\w/g, (letter) => letter.toUpperCase());
}

export default function Dashboard({
  userEmail, role, clinicName, branchName, patientCount, appointmentCount, teamCount, appointments
}: DashboardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [active, setActive] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");

  function choose(name: string) {
    setActive(name);
    setMenuOpen(false);
    if (name === "Settings") { router.push("/settings"); return; }
    if (name === "Patients") { router.push("/patients"); return; }
    if (name === "Appointments") { router.push("/appointments"); return; }
    if (name === "Treatment plans") { router.push("/treatment-plans"); return; }
    if (name === "Billing & payments") { router.push("/billing"); return; }
    if (name === "Laboratory") { router.push("/laboratory"); return; }
    if (name === "Inventory") { router.push("/inventory"); return; }
    if (name === "Team & access") { router.push("/team"); return; }
    if (name === "Reports") { router.push("/reports"); return; }
    if (name !== "Overview") setToast(`${name} is being prepared and is not enabled yet.`);
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="app-shell">
      {menuOpen && <button aria-label="Close menu" className="mobile-scrim" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark" aria-label="POCKETDENTAL PRO tooth logo">
            <svg viewBox="0 0 32 32" width="23" height="23" role="img" aria-hidden="true">
              <path d="M10.1 3.8c-3.6 0-6.1 2.8-6.1 6.7 0 4.4 2.2 7.5 3.5 11.3.9 2.7 1.4 6.2 3.5 6.2 2 0 2.1-5.4 5-5.4s3 5.4 5 5.4c2.1 0 2.6-3.5 3.5-6.2 1.3-3.8 3.5-6.9 3.5-11.3 0-3.9-2.5-6.7-6.1-6.7-2.5 0-3.9 1.4-5.9 1.4s-3.4-1.4-5.9-1.4Z" fill="currentColor"/>
              <path d="M11 8.1c1.5-.8 2.8-.8 5-.1" fill="none" stroke="#e6f3f0" strokeWidth="1.7" strokeLinecap="round"/>
            </svg>
          </div>
          <div><strong>POCKETDENTAL</strong><span>PRO WORKSPACE</span></div>
          <button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={19}/></button>
        </div>
        <div className="clinic-switch">
          <div className="clinic-avatar">{clinicName.slice(0, 2).toUpperCase()}</div>
          <div className="clinic-copy"><strong>{clinicName}</strong><span>{branchName}</span></div>
          <ChevronDown size={16}/>
        </div>
        <nav className="side-nav">
          {nav.map(group => <section key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.items.map(item => {
              const Icon = item.icon;
              return <button key={item.name} onClick={() => choose(item.name)} className={`nav-item ${active === item.name ? "nav-active" : ""}`}>
                <Icon size={18}/><span>{item.name}</span>
              </button>;
            })}
          </section>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Product guidance and module walkthroughs are being prepared.</p><button onClick={() => setToast("The product guide is not connected yet.")}>Help centre <ArrowUpRight size={13}/></button></div>
          <div className="profile-row"><div className="profile-avatar">{(userEmail.slice(0,2) || "U").toUpperCase()}</div><div className="profile-identity"><strong>{userEmail}</strong><span>{titleCase(role)}</span></div><button className="profile-signout" title="Sign out" aria-label="Sign out" disabled={signingOut} onClick={signOut}><LogOut size={16}/></button></div>
          <div className="powered">A product by <b>SVANAM SOFTS</b></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="top-left"><button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div className="crumb">Workspace <span>/</span> <b>{active}</b></div></div>
          <div className="top-actions">
            <label className="global-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patients, appointments..." /><kbd>⌘ K</kbd></label>
            <button className="icon-btn notification" aria-label="Notifications" onClick={() => setToast("There are no notifications to show.")}><Bell size={19}/></button>
            <div className="account-chip"><div className="account-meta"><b>{userEmail}</b><span>{titleCase(role)}</span></div><button className="icon-btn signout-btn" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={signOut}><LogOut size={17}/></button></div>
          </div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div><div className="eyebrow"><span className="live-dot"/> {new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date()).toUpperCase()}</div><h1>Welcome to your clinic <span>✦</span></h1><p>Your workspace summary is based on saved clinic records.</p></div>
            <button className="primary-btn" onClick={() => choose("Patients")}><Plus size={17}/> Register patient</button>
          </div>

          <div className="stats-grid stats-grid-three">
            <article className="stat-card"><div className="stat-top"><span>Today's appointments</span><span className="stat-icon teal"><CalendarDays size={18}/></span></div><div className="stat-value">{appointmentCount}</div><div className="stat-foot">Scheduled for today · India time</div></article>
            <article className="stat-card"><div className="stat-top"><span>Active patients</span><span className="stat-icon blue"><Users size={18}/></span></div><div className="stat-value">{patientCount}</div><div className="stat-foot">Non-archived patient records</div></article>
            <article className="stat-card"><div className="stat-top"><span>Active team members</span><span className="stat-icon gold"><ShieldCheck size={18}/></span></div><div className="stat-value">{teamCount}</div><div className="stat-foot">Active clinic memberships</div></article>
          </div>

          <div className="content-grid">
            <section className="panel schedule-panel">
              <div className="panel-head"><div><h2>Today's schedule</h2><p>Appointments saved for today</p></div><button className="text-btn" onClick={() => choose("Appointments")}>Appointments <ArrowUpRight size={14}/></button></div>
              {appointments.length ? <div className="appointment-list">{appointments.map((appointment) => <div className="appointment" key={appointment.id}>
                <div className="time-col">{formatTime(appointment.startsAt)}</div>
                <div className="patient-avatar mint"><Users size={14}/></div>
                <div className="patient-info"><strong>{appointment.patientName}</strong><span>{appointment.reason || "Appointment"}</span></div>
                <span className="status">{titleCase(appointment.status)}</span>
              </div>)}</div> : <div className="empty-state"><CalendarDays size={24}/><strong>No appointments today</strong><span>Appointments will appear here after they are saved in this clinic.</span></div>}
            </section>

            <section className="panel activity-panel">
              <div className="panel-head"><div><h2>Recent activity</h2><p>Clinic actions and record updates</p></div><Activity size={18} color="#8b98a7"/></div>
              <div className="empty-state activity-empty"><ClipboardList size={24}/><strong>Activity history is not connected yet</strong><span>This panel will show verified clinic activity after the audit timeline is implemented.</span></div>
            </section>
          </div>

          <div className="bottom-grid">
            <section className="panel quick-panel"><div className="panel-head"><div><h2>Clinic modules</h2><p>Open a section to see its implementation status</p></div></div><div className="quick-actions">
              <button onClick={() => choose("Patients")}><span className="quick-icon q-teal"><Users size={18}/></span><b>Patients</b><small>Patient registration and records</small></button>
              <button onClick={() => choose("Appointments")}><span className="quick-icon q-blue"><CalendarDays size={18}/></span><b>Appointments</b><small>Scheduling and visit status</small></button>
              <button onClick={() => choose("Billing & payments")}><span className="quick-icon q-gold"><CreditCard size={18}/></span><b>Billing</b><small>Invoices and collections</small></button>
              <button onClick={() => choose("Clinical records")}><span className="quick-icon q-purple"><ClipboardList size={18}/></span><b>Clinical records</b><small>Clinical notes and charting</small></button>
            </div></section>
            <section className="panel health-panel"><div className="panel-head"><div><h2>Workspace status</h2><p>Current setup information</p></div><span className="soft-pill">Authenticated</span></div>
              <div className="health-row"><span className="health-symbol"><ShieldCheck size={17}/></span><div><b>Clinic access</b><small>Signed-in membership verified</small></div><span className="safe-label">Active</span></div>
              <div className="health-row"><span className="health-symbol amber"><Package size={17}/></span><div><b>Clinic data</b><small>Counts are read from the clinic database</small></div><strong>{patientCount} patients</strong></div>
              <div className="health-row"><span className="health-symbol green"><Wallet size={17}/></span><div><b>Billing module</b><small>Not enabled in this release</small></div><span className="safe-label">Pending</span></div>
            </section>
          </div>
          <footer className="page-footer"><span>© 2026 POCKETDENTAL PRO</span><span>Designed for better clinic care <span className="footer-heart">♥</span></span></footer>
        </div>
      </section>
      {toast && <div className="toast" role="status">{toast}<button onClick={() => setToast("")} aria-label="Dismiss"><X size={15}/></button></div>}
    </main>
  );
}
