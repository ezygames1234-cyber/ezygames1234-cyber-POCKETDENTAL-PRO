"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { activityActor, activityLabel, formatActivityDate, type ClinicActivityItem } from "@/lib/activity";
import {
  Activity, CalendarDays, ChevronDown, CircleHelp, ClipboardList, CreditCard, LogOut,
  FileBarChart, FlaskConical, LayoutDashboard, Menu, Package, Plus, Search,
  Settings, ShieldCheck, Smile, Users, Wallet, Bell, ArrowUpRight,
  X, Palette, Newspaper, RefreshCw, ExternalLink, Globe2
} from "lucide-react";
import { useClinicTheme, type ClinicTheme } from "@/components/theme-provider";
import { switchActivePractice } from "@/app/actions/practice";
import type { ActivePracticeMembership, ActivePracticeOption } from "@/lib/active-practice";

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

type DentalNewsItem = { id: string; title: string; summary: string; date: string; journal: string; source: string; url: string };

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
  activity: ClinicActivityItem[];
  memberships: ActivePracticeMembership[];
  practices: ActivePracticeOption[];
  activePracticeId: string;
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function formatNewsDate(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  }).format(date);
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\\b\\w/g, (letter) => letter.toUpperCase());
}

export default function Dashboard({
  userEmail, role, clinicName, branchName, patientCount, appointmentCount, teamCount, appointments, activity, memberships, practices, activePracticeId
}: DashboardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [active, setActive] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState("");
  const { theme, setTheme } = useClinicTheme();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [newsCategory, setNewsCategory] = useState("latest");
  const [newsRegion, setNewsRegion] = useState<"global" | "india">("global");
  const [newsItems, setNewsItems] = useState<DentalNewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState("");
  const [newsUpdatedAt, setNewsUpdatedAt] = useState("");
  const [newsRefresh, setNewsRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setNewsLoading(true);
    setNewsError("");
    setNewsItems([]);
    fetch(`/api/dental-news?region=${newsRegion}&category=${newsCategory}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Dental news is temporarily unavailable.");
        const loadedItems = Array.isArray(payload.items) ? payload.items : [];
        if (!loadedItems.length) throw new Error("No global dental research results were returned. Please refresh in a moment.");
        setNewsItems(loadedItems);
        setNewsUpdatedAt(payload.updatedAt ?? "");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== "AbortError") { setNewsItems([]); setNewsError(error.message); }
      })
      .finally(() => { if (!controller.signal.aborted) setNewsLoading(false); });
    return () => controller.abort();
  }, [newsCategory, newsRegion, newsRefresh]);

  function choose(name: string) {
    setActive(name);
    setMenuOpen(false);
    if (name === "Clinical records") { router.push("/clinical-records"); return; }
    if (name === "Settings") { router.push("/settings"); return; }
    if (name === "Patients") { router.push("/patients"); return; }
    if (name === "Dental chart") { router.push("/patients?intent=dental-chart"); return; }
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
          <div className="brand-mark" aria-label="POCKETDENTAL PRO tooth logo"><svg width="23" height="23" viewBox="0 0 32 32" role="img" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16 3.2c-2.1 0-3.8 1.1-5.5 1.1-1.2 0-2.4-.6-3.8-.2C3.8 4.8 2.8 7.7 3.2 11.2c.4 3.6 2.1 7.2 3.4 10.1 1.2 2.7 2.1 6.5 4.3 7.1 2.4.7 2.8-3.4 3.8-6.1.4-1.2.8-2 1.3-2s.9.8 1.3 2c1 2.7 1.4 6.8 3.8 6.1 2.2-.6 3.1-4.4 4.3-7.1 1.3-2.9 3-6.5 3.4-10.1.4-3.5-.6-6.4-3.5-7.1-1.4-.4-2.6.2-3.8.2-1.7 0-3.4-1.1-5.5-1.1Z"/></svg></div>
          <div><strong>POCKETDENTAL</strong><span>PRO WORKSPACE</span></div>
          <button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={19}/></button>
        </div>
        {memberships.length > 1 ? (
          <form action={switchActivePractice} className="clinic-switch">
            <div className="clinic-avatar">{clinicName.slice(0, 2).toUpperCase()}</div>
            <div className="clinic-copy">
              <strong>{clinicName}</strong>
              <select name="practice_id" defaultValue={activePracticeId} aria-label="Choose active clinic">
                {practices.filter((practice) => memberships.some((membership) => membership.practice_id === practice.id)).map((practice) => (
                  <option key={practice.id} value={practice.id}>{practice.name}</option>
                ))}
              </select>
            </div>
            <input type="hidden" name="return_to" value="/" />
            <button type="submit" aria-label="Switch clinic"><ChevronDown size={16}/></button>
          </form>
        ) : (
          <div className="clinic-switch">
            <div className="clinic-avatar">{clinicName.slice(0, 2).toUpperCase()}</div>
            <div className="clinic-copy"><strong>{clinicName}</strong><span>{branchName}</span></div>
            <ChevronDown size={16}/>
          </div>
        )}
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
          <div className="powered">Product of <a href="https://www.svanamsofts.com" target="_blank" rel="noopener noreferrer">www.svanamsofts.com</a></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="top-left"><button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div className="crumb">Workspace <span>/</span> <b>{active}</b></div></div>
          <a className="top-brand" href="https://www.svanamsofts.com" target="_blank" rel="noopener noreferrer" aria-label="Visit SVANAM SOFTS website"><img src="/svanam-softs-logo.svg" alt="SVANAM SOFTS — Technology that moves business forward" /></a>
          <div className="top-actions">
            <form className="global-search" action="/patients" method="get" role="search" aria-label="Search clinic patients"><Search size={17}/><input name="search" type="search" placeholder="Search patients by name or mobile..." aria-label="Search patients by name or mobile number" /><kbd>Enter</kbd></form>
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
              <div className="panel-head"><div><h2>Recent activity</h2><p>Verified clinic actions and record updates</p></div><button type="button" className="text-btn" onClick={() => router.push("/activity")}>View history <ArrowUpRight size={14}/></button></div>
              {activity.length ? <div className="activity-list">{activity.map((item) => <article className="activity-entry" key={item.id}>
                <span className="activity-entry-icon"><Activity size={15}/></span>
                <div className="activity-entry-copy"><strong>{activityLabel(item.action, item.entity_type)}</strong><span>{activityActor(item.actor_role)} · {formatActivityDate(item.created_at)}</span></div>
              </article>)}</div> : <div className="empty-state activity-empty"><ClipboardList size={24}/><strong>No activity recorded yet</strong><span>New clinic actions will appear here after they are saved.</span></div>}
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
              <button type="button" className="health-row health-row-action" onClick={() => router.push("/team")} aria-label="Open clinic access and team settings"><span className="health-symbol"><ShieldCheck size={17}/></span><span className="health-copy"><b>Clinic access</b><small>Signed-in membership verified</small></span><span className="safe-label">Active</span><ArrowUpRight size={15} aria-hidden="true"/></button>
              <button type="button" className="health-row health-row-action" onClick={() => router.push("/patients")} aria-label="Open clinic patient data"><span className="health-symbol amber"><Package size={17}/></span><span className="health-copy"><b>Clinic data</b><small>Counts are read from the clinic database</small></span><strong>{patientCount} patients</strong><ArrowUpRight size={15} aria-hidden="true"/></button>
              <button type="button" className="health-row health-row-action" onClick={() => router.push("/billing")} aria-label="Open Billing and payments"><span className="health-symbol green"><Wallet size={17}/></span><span className="health-copy"><b>Billing module</b><small>Invoices, receipts and outstanding balances</small></span><span className="safe-label">Active</span><ArrowUpRight size={15} aria-hidden="true"/></button>
            </section>
          </div>
          <section className="panel dental-news-panel">
            <div className="panel-head dental-news-head">
              <div><div className="news-eyebrow"><Newspaper size={14}/> DENTAL INTELLIGENCE</div><h2>Dental news & innovations</h2><p>{newsRegion === "india" ? "Indian dental headlines from specialist media and multiple publishers" : "Peer-reviewed research from PubMed / MEDLINE and Europe PMC"}</p></div>
              <button type="button" className="news-refresh" onClick={() => setNewsRefresh((value) => value + 1)} aria-label="Refresh dental news" title="Refresh feed"><RefreshCw size={16}/></button>
            </div>
            <div className="news-region-switch" role="group" aria-label="Choose dental news region">
              <button type="button" className={newsRegion === "global" ? "news-region-button active" : "news-region-button"} aria-pressed={newsRegion === "global"} onClick={() => setNewsRegion("global")}><Globe2 size={14}/> Global research</button>
              <button type="button" className={newsRegion === "india" ? "news-region-button india active" : "news-region-button india"} aria-pressed={newsRegion === "india"} onClick={() => setNewsRegion("india")}><Newspaper size={14}/> Indian Dental News</button>
            </div>
            {newsRegion === "global" && <div className="news-tabs" role="tablist" aria-label="Dental research categories">
              {[["latest","Latest"],["treatment","Treatment"],["technology","Technology"],["research","Research"]].map(([value,label]) => <button key={value} type="button" role="tab" aria-selected={newsCategory === value} className={newsCategory === value ? "news-tab active" : "news-tab"} onClick={() => setNewsCategory(value)}>{label}</button>)}
            </div>}
            {newsLoading ? <div className="news-state"><span className="news-spinner"/> Loading recent dental publications…</div> :
              newsError ? <div className="news-state news-error">{newsError} <button type="button" onClick={() => setNewsRefresh((value) => value + 1)}>Try again</button></div> :
              newsItems.length ? <>
                <a className="dental-news-featured" href={newsItems[0].url} target="_blank" rel="noopener noreferrer">
                  <span className="featured-label">{newsRegion === "india" ? "INDIAN DENTAL NEWS HIGHLIGHT" : "FEATURED RESEARCH BRIEF"}</span>
                  <strong>{newsItems[0].title}</strong>
                  <span className="featured-summary">{newsItems[0].summary}</span>
                  <small>{newsItems[0].source || newsItems[0].journal}{newsItems[0].date ? ` · ${formatNewsDate(newsItems[0].date)}` : ""}</small>
                  <span className="featured-link">Read original publication <ExternalLink size={13}/></span>
                </a>
                {newsItems.length > 1 && <div className="dental-news-list">{newsItems.slice(1).map((item) => <a className="dental-news-item" key={item.id} href={item.url} target="_blank" rel="noopener noreferrer"><span className="news-item-copy"><strong>{item.title}</strong><small>{item.source || item.journal}{item.date ? ` · ${formatNewsDate(item.date)}` : ""}</small></span><ExternalLink size={15} aria-hidden="true"/></a>)}</div>}
              </> :
              <div className="news-state">No matching publications were returned for this category.</div>}
            <div className="news-foot"><span>{newsUpdatedAt ? `Updated daily · checked ${new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(newsUpdatedAt))}` : "Updated daily when the feed is requested"}</span><a href={newsRegion === "india" ? "https://in.dental-tribune.com/news/" : "https://pubmed.ncbi.nlm.nih.gov/"} target="_blank" rel="noopener noreferrer">{newsRegion === "india" ? "Open Indian dental news" : "Sources: PubMed · Europe PMC"} <ArrowUpRight size={13}/></a></div>
          </section>

          <footer className="page-footer"><span>Product of <a href="https://www.svanamsofts.com" target="_blank" rel="noopener noreferrer">www.svanamsofts.com</a> · © 2026 POCKETDENTAL PRO</span><span>Designed for better clinic care <span className="footer-heart">♥</span></span></footer>
        </div>
      </section>
      {toast && <div className="toast" role="status">{toast}<button onClick={() => setToast("")} aria-label="Dismiss"><X size={15}/></button></div>}
      <div className="theme-dock">
        {themeMenuOpen && <div className="theme-menu" role="group" aria-label="Choose dashboard theme">
          <span className="theme-menu-title">Choose a colour theme</span>
          {([["citrus","Citrus cream","Warm cream · orange · chocolate"],["spectrum","Modern spectrum","Crimson · orange · aqua · navy"],["navy","Clinical blue","Deep navy · blue · sky"]] as [ClinicTheme,string,string][]).map(([value,label,description]) => <button key={value} type="button" className={theme === value ? "theme-option selected" : "theme-option"} onClick={() => { setTheme(value); setThemeMenuOpen(false); }}><span className={`theme-swatch ${value}`}/><span><b>{label}</b><small>{description}</small></span>{theme === value && <span className="theme-check">✓</span>}</button>)}
        </div>}
        <button type="button" className="theme-dock-button" onClick={() => setThemeMenuOpen((open) => !open)} aria-expanded={themeMenuOpen} aria-label="Open colour theme selector" title="Change colour theme"><Palette size={19}/><span>Theme</span></button>
      </div>

    </main>
  );
}
