"use client";

export default function HandbookPrintButton() {
  return (
    <button
      type="button"
      className="handbook-screen-only"
      onClick={() => window.print()}
      style={{border:0,borderRadius:8,padding:"10px 14px",background:"#007BFF",color:"#fff",fontWeight:700,cursor:"pointer"}}
    >
      Save / Print handbook as PDF
    </button>
  );
}
