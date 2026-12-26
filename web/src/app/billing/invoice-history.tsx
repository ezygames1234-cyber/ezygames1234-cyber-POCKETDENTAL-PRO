"use client";

import { useState } from "react";

type HistoryInvoice = { id: string; issueDate: string; amountPaidPaise: number };
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export default function InvoiceHistory({ invoices }: { invoices: HistoryInvoice[] }) {
  const [open, setOpen] = useState(false);
  return <section className="patients-card">
    <div className="patients-card-head">
      <div><h2>Invoice History</h2><p>Completed, fully paid invoices.</p></div>
      <button type="button" className="patient-secondary" onClick={() => setOpen(value => !value)} aria-expanded={open}>
        {open ? "Hide Invoice History" : "Invoice History"} ({invoices.length})
      </button>
    </div>
    {open && (invoices.length ? <div className="clinical-note-list">
      {invoices.map(invoice => <article className="clinical-note" key={invoice.id}>
        <p><b>Invoice date:</b> {invoice.issueDate}</p>
        <p><b>Amount paid:</b> {money(invoice.amountPaidPaise)}</p>
      </article>)}
    </div> : <p className="patient-empty">No completed invoices yet.</p>)}
  </section>;
}
