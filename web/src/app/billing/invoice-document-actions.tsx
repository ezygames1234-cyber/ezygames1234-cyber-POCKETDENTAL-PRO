"use client";

type InvoiceItem = { description: string; amountPaise: number };
type Props = {
  clinicName: string;
  patientName: string;
  invoiceNumber: string;
  issueDate: string;
  description: string;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidPaise: number;
  dueDate: string | null;
  items?: InvoiceItem[];
};

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export default function InvoiceDocumentActions(props: Props) {
  const outstanding = props.totalPaise - props.paidPaise;
  const rows = props.items?.length ? props.items : [{ description: props.description, amountPaise: props.subtotalPaise }];
  const print = () => {
    const target = window.open("", "_blank");
    if (!target) return;
    const itemRows = rows.map(item => "<tr><td>" + escapeHtml(item.description) + "</td><td>" + money(item.amountPaise) + "</td></tr>").join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(props.invoiceNumber)}</title><style>
      @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#182333;margin:0}.invoice{max-width:180mm;margin:auto}header{border-bottom:2px solid #245d87;padding-bottom:14px;margin-bottom:22px}h1{font-size:24px;margin:0 0 8px;color:#173d5b}h2{font-size:18px;margin:0 0 20px}p{line-height:1.5;margin:6px 0}.meta{display:flex;justify-content:space-between;gap:20px;margin:18px 0 26px}.meta>div{flex:1}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{text-align:left;padding:11px 9px;border-bottom:1px solid #dce3ea}th:last-child,td:last-child{text-align:right}.totals{width:300px;margin:20px 0 0 auto}.totals p{display:flex;justify-content:space-between}.grand{font-size:18px;font-weight:700;border-top:2px solid #24364a;padding-top:10px}.balance{font-weight:700}.footer{margin-top:65px;padding-top:12px;border-top:1px solid #dce3ea;text-align:center;font-size:10px;color:#596779}.footer a{color:#1769aa;text-decoration:underline}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
      </style></head><body><main class="invoice"><header><h1>${escapeHtml(props.clinicName)}</h1><p>Patient invoice</p></header><h2>INVOICE</h2><div class="meta"><div><p><b>Invoice:</b> ${escapeHtml(props.invoiceNumber)}</p><p><b>Patient:</b> ${escapeHtml(props.patientName)}</p></div><div><p><b>Issue date:</b> ${escapeHtml(props.issueDate)}</p><p><b>Due date:</b> ${escapeHtml(props.dueDate || "—")}</p></div></div><table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>${itemRows}</tbody></table><section class="totals"><p><span>Subtotal</span><b>${money(props.subtotalPaise)}</b></p><p><span>GST / Tax</span><b>${money(props.taxPaise)}</b></p><p class="grand"><span>Total</span><b>${money(props.totalPaise)}</b></p><p><span>Paid</span><b>${money(props.paidPaise)}</b></p><p class="balance"><span>Balance due</span><span>${money(outstanding)}</span></p></section><footer class="footer">Developer: <b>SVANAM SOFTS</b> · <a href="https://www.svanamsofts.com">www.svanamsofts.com</a></footer></main><script>window.addEventListener("afterprint",()=>window.close(),{once:true});window.addEventListener("load",()=>setTimeout(()=>window.print(),250),{once:true});</script></body></html>`;
    target.document.open(); target.document.write(html); target.document.close();
  };
  const share = () => {
    const message = [
      "Invoice from " + props.clinicName,
      "Invoice: " + props.invoiceNumber,
      "Patient: " + props.patientName,
      "Date: " + props.issueDate,
      ...rows.map((item, index) => (index + 1) + ". " + item.description + " — " + money(item.amountPaise)),
      "Subtotal: " + money(props.subtotalPaise),
      "GST / Tax: " + money(props.taxPaise),
      "Total: " + money(props.totalPaise),
      "Paid: " + money(props.paidPaise),
      "Balance due: " + money(outstanding),
      "",
      "Developer: SVANAM SOFTS · www.svanamsofts.com",
      "Please attach the PDF saved using Print / Save PDF."
    ].join("\n");
    window.open("https://wa.me/?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  };
  return <div className="prescription-actions invoice-document-actions">
    <button type="button" className="patient-submit" onClick={print}>Print / Save PDF</button>
    <button type="button" className="patient-submit" onClick={share}>Share on WhatsApp</button>
  </div>;
}
