"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Activity, CalendarDays, ChevronDown, CircleHelp, ClipboardList, CreditCard, LogOut,
  FileBarChart, FlaskConical, LayoutDashboard, Menu, Package, Plus, Search,
  Settings, ShieldCheck, Smile, Users, Wallet, Bell, ArrowUpRight, Clock3,
  MoreHorizontal, Stethoscope, X
} from "lucide-react";

const nav = [
  { label: "Workspace", items: [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Appointments", icon: CalendarDays, count: "8" },
    { name: "Patients", icon: Users },
    { name: "Dental chart", icon: Smile }
  ]},
  { label: "Clinic operations", items: [
    { name: "Clinical records", icon: ClipboardList },
    { name: "Billing & payments", icon: CreditCard },
    { name: "Laboratory", icon: FlaskConical, count: "3" },
    { name: "Inventory", icon: Package }
  ]},
  { label: "Management", items: [
    { name: "Reports", icon: FileBarChart },
    { name: "Team & access", icon: ShieldCheck },
    { name: "Settings", icon: Settings }
  ]}
];

const appointments = [
  { time: "09:00 AM", name: "Ananya Rao", detail: "Cleaning · Dr. Mehta", status: "Arrived", initials: "AR", tone: "mint" },
  { time: "09:30 AM", name: "Rahul Patil", detail: "Root canal · Dr. Mehta", status: "In treatment", initials: "RP", tone: "blue" },
  { time: "10:15 AM", name: "Meera Kulkarni", detail: "Consultation · Dr. Shah", status: "Confirmed", initials: "MK", tone: "peach" },
  { time: "11:00 AM", name: "Vikram Desai", detail: "Crown fitting · Dr. Shah", status: "Confirmed", initials: "VD", tone: "violet" }
];

const activities = [
  { title: "Payment received", note: "Ananya Rao · Consultation", amount: "+ ₹800", time: "8:52 AM", icon: Wallet },
  { title: "New patient registered", note: "Kiran Joshi · Patient ID #1048", amount: "", time: "8:35 AM", icon: Users },
  { title: "Lab case updated", note: "Zirconia crown · Case #L-208", amount: "Ready", time: "Yesterday", icon: FlaskConical }
];

export default function Home({ userEmail, role }: { userEmail: string; role: string }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [active, setActive] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newPatient, setNewPatient] = useState("");
  const [toast, setToast] = useState("");

  function choose(name: string) {
    setActive(name);
    setMenuOpen(false);
    if (name !== "Overview") setToast(name + " module is scaffolded for the next build phase.");
  }

  return (
    <main className="app-shell">
      {menuOpen && <button aria-label="Close menu" className="mobile-scrim" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Stethoscope size={21}/></div>
          <div><strong>POCKETDENTAL</strong><span>PRO WORKSPACE</span></div>
          <button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={19}/></button>
        </div>
        <button className="clinic-switch">
          <div className="clinic-avatar">SC</div>
          <div className="clinic-copy"><strong>SmileCare Dental</strong><span>Vijayapura · Main clinic</span></div>
          <ChevronDown size={16}/>
        </button>
        <nav className="side-nav">
          {nav.map(group => <section key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.items.map(item => {
              const Icon = item.icon;
              return <button key={item.name} onClick={() => choose(item.name)} className={`nav-item ${active === item.name ? "nav-active" : ""}`}>
                <Icon size={18}/><span>{item.name}</span>{("count" in item) && <small>{item.count}</small>}
              </button>;
            })}
          </section>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Explore the product guide and quick tips.</p><button onClick={() => setToast("Product guide will be connected in a later phase.")}>Open help centre <ArrowUpRight size={13}/></button></div>
          <div className="profile-row"><div className="profile-avatar">{(userEmail.slice(0,2) || "U").toUpperCase()}</div><div className="profile-identity"><strong>{userEmail}</strong><span>{role.replaceAll("_", " ")}</span></div><button className="profile-signout" title="Sign out" aria-label="Sign out" disabled={signingOut} onClick={async () => { setSigningOut(true); await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }}><LogOut size={16}/></button></div>
          <div className="powered">A product by <b>SVANAM SOFTS</b></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="top-left"><button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div className="crumb">Workspace <span>/</span> <b>{active}</b></div></div>
          <div className="top-actions">
            <label className="global-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patients, appointments..." /><kbd>⌘ K</kbd></label>
            <button className="icon-btn notification" aria-label="Notifications" onClick={() => setToast("You're all caught up.")}><Bell size={19}/><i/></button>
            <div className="account-chip"><div className="account-meta"><b>{userEmail}</b><span>{role.replaceAll("_", " ")}</span></div><button className="icon-btn signout-btn" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={async () => { setSigningOut(true); await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }}><LogOut size={17}/></button></div>
          </div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div><div className="eyebrow"><span className="live-dot"/> {new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase()}</div><h1>Good morning, Admin <span>✦</span></h1><p>Here’s what’s happening at your clinic today.</p></div>
            <button className="primary-btn" onClick={() => setShowNew(true)}><Plus size={17}/> Add new patient</button>
          </div>

          <div className="stats-grid">
            <article className="stat-card"><div className="stat-top"><span>Today's appointments</span><span className="stat-icon teal"><CalendarDays size={18}/></span></div><div className="stat-value">18 <small className="trend positive">+3</small></div><div className="stat-foot">Compared with yesterday</div><div className="mini-bars"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></article>
            <article className="stat-card"><div className="stat-top"><span>Patients seen</span><span className="stat-icon blue"><Users size={18}/></span></div><div className="stat-value">06 <small className="stat-muted">of 18</small></div><div className="stat-foot">2 currently in treatment</div><div className="progress"><i style={{width:"33%"}}/></div></article>
            <article className="stat-card"><div className="stat-top"><span>Collections today</span><span className="stat-icon gold"><Wallet size={18}/></span></div><div className="stat-value">₹ 12,450</div><div className="stat-foot"><span className="trend positive">+12.8%</span> vs. last Tuesday</div><div className="sparkline"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></article>
            <article className="stat-card"><div className="stat-top"><span>Pending payments</span><span className="stat-icon rose"><Activity size={18}/></span></div><div className="stat-value">₹ 8,200</div><div className="stat-foot">Across 5 patient accounts</div><div className="stat-link" onClick={() => choose("Billing & payments")}>Review outstanding <ArrowUpRight size={13}/></div></article>
          </div>

          <div className="content-grid">
            <section className="panel schedule-panel">
              <div className="panel-head"><div><h2>Today’s schedule</h2><p>Your next appointments at a glance</p></div><button className="text-btn" onClick={() => choose("Appointments")}>View calendar <ArrowUpRight size={14}/></button></div>
              <div className="schedule-meta"><span><i className="legend-dot green"/> 18 appointments</span><span><Clock3 size={14}/> Last updated just now</span></div>
              <div className="appointment-list">{appointments.map((a, i) => <div className="appointment" key={a.name}><div className="time-col">{a.time}</div><div className={`patient-avatar ${a.tone}`}>{a.initials}</div><div className="patient-info"><strong>{a.name}</strong><span>{a.detail}</span></div><span className={`status status-${i}`}>{a.status}</span><button className="more-btn" aria-label={`More actions for ${a.name}`}><MoreHorizontal size={18}/></button></div>)}</div>
              <button className="schedule-footer" onClick={() => choose("Appointments")}>See all 18 appointments <ArrowUpRight size={14}/></button>
            </section>

            <section className="panel activity-panel">
              <div className="panel-head"><div><h2>Recent activity</h2><p>Latest updates from your clinic</p></div><button className="icon-btn subtle" aria-label="More activity"><MoreHorizontal size={19}/></button></div>
              <div className="activity-list">{activities.map(a => { const Icon = a.icon; return <div className="activity-item" key={a.title}><div className="activity-icon"><Icon size={17}/></div><div className="activity-copy"><strong>{a.title}</strong><span>{a.note}</span><small>{a.time}</small></div>{a.amount && <b>{a.amount}</b>}</div>; })}</div>
              <button className="schedule-footer" onClick={() => setToast("Full activity timeline is coming in the next module.")}>View activity log <ArrowUpRight size={14}/></button>
            </section>
          </div>

          <div className="bottom-grid">
            <section className="panel quick-panel"><div className="panel-head"><div><h2>Quick actions</h2><p>Common tasks, one click away</p></div></div><div className="quick-actions">
              <button onClick={() => setShowNew(true)}><span className="quick-icon q-teal"><Users size={18}/></span><b>Register patient</b><small>Add a new patient record</small></button>
              <button onClick={() => choose("Appointments")}><span className="quick-icon q-blue"><CalendarDays size={18}/></span><b>Book appointment</b><small>Find an available time slot</small></button>
              <button onClick={() => choose("Billing & payments")}><span className="quick-icon q-gold"><CreditCard size={18}/></span><b>Create invoice</b><small>Prepare a patient bill</small></button>
              <button onClick={() => choose("Clinical records")}><span className="quick-icon q-purple"><ClipboardList size={18}/></span><b>Clinical note</b><small>Record a patient visit</small></button>
            </div></section>
            <section className="panel health-panel"><div className="panel-head"><div><h2>Clinic at a glance</h2><p>Operational reminders</p></div><span className="soft-pill">Live overview</span></div><div className="health-row"><span className="health-symbol"><FlaskConical size={17}/></span><div><b>Laboratory cases</b><small>3 cases awaiting updates</small></div><strong>3 <ArrowUpRight size={13}/></strong></div><div className="health-row"><span className="health-symbol amber"><Package size={17}/></span><div><b>Low stock items</b><small>2 items need attention</small></div><strong>2 <ArrowUpRight size={13}/></strong></div><div className="health-row"><span className="health-symbol green"><ShieldCheck size={17}/></span><div><b>Data protection</b><small>Demo workspace · no patient data</small></div><span className="safe-label">Protected</span></div></section>
          </div>
          <footer className="page-footer"><span>© 2026 POCKETDENTAL PRO</span><span>Designed for better clinic care <span className="footer-heart">♥</span></span></footer>
        </div>
      </section>

      {showNew && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowNew(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="new-patient-title"><div className="modal-head"><div><span className="eyebrow">PATIENT MANAGEMENT</span><h2 id="new-patient-title">Register a patient</h2></div><button className="icon-btn" onClick={() => setShowNew(false)} aria-label="Close"><X size={19}/></button></div><p className="modal-note">This is a UI preview. Patient records will be connected to the secure clinic database after environment setup.</p><label className="field-label">Patient full name<input autoFocus value={newPatient} onChange={e => setNewPatient(e.target.value)} placeholder="Enter patient's name"/></label><label className="field-label">Mobile number<input placeholder="+91 00000 00000" inputMode="tel"/></label><div className="modal-actions"><button className="secondary-btn" onClick={() => setShowNew(false)}>Cancel</button><button className="primary-btn" onClick={() => { setShowNew(false); setToast(newPatient.trim() ? "Demo only: " + newPatient + " was not saved. Database connection is not configured." : "Enter a patient name to continue."); }}>Continue <ArrowUpRight size={15}/></button></div></section></div>}
      {toast && <div className="toast" role="status">{toast}<button onClick={() => setToast("")} aria-label="Dismiss"><X size={15}/></button></div>}
    </main>
  );
}
