import Link from "next/link";

export default function HelpHandbookPage() {
  return (
    <main style={{ minHeight: "100vh", background: "#f4f7fb", padding: "24px", color: "#17233b" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 18 }}>
          <div>
            <p style={{ color: "#087cf0", fontWeight: 800, letterSpacing: 1, fontSize: 11 }}>POCKETDENTAL PRO · HELP CENTRE</p>
            <h1 style={{ fontSize: 26, fontWeight: 800, margin: "4px 0" }}>Product Guidance & Module Walkthrough</h1>
            <p style={{ color: "#607087", fontSize: 13, margin: 0 }}>The complete 15-page clinic operating handbook.</p>
          </div>
          <Link href="/" style={{ color: "#087cf0", fontWeight: 700, textDecoration: "none" }}>Back to app</Link>
        </div>
        <section style={{ background: "white", border: "1px solid #dce6f1", borderRadius: 16, overflow: "hidden", boxShadow: "0 8px 30px #0b397018" }}>
          <iframe title="POCKETDENTAL PRO product guidance handbook" src="/help/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf" style={{ width: "100%", height: "calc(100vh - 145px)", minHeight: 620, border: 0 }} />
        </section>
      </div>
    </main>
  );
}
