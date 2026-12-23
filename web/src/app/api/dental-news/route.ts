import { NextResponse } from "next/server";

export const runtime = "edge";

const categories: Record<string, string> = {
  latest: '(dentistry OR dental OR oral health) AND (clinical OR treatment OR technology OR innovation)',
  treatment: '(dentistry OR dental) AND (treatment OR implant OR endodontic OR orthodontic OR periodontic OR restorative)',
  technology: '(dentistry OR dental) AND (artificial intelligence OR 3D printing OR digital dentistry OR robotics OR imaging)',
  research: '(dentistry OR oral health) AND (clinical trial OR systematic review OR research OR guideline)',
};

type PubMedSummary = {
  uid?: string;
  title?: string;
  pubdate?: string;
  fulljournalname?: string;
  source?: string;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = (searchParams.get("category") || "latest").toLowerCase();
  const term = categories[category] || categories.latest;
  try {
    const searchUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
    searchUrl.search = new URLSearchParams({
      db: "pubmed",
      term,
      retmode: "json",
      retmax: "8",
      sort: "date",
    }).toString();
    const searchResponse = await fetch(searchUrl, { next: { revalidate: 86400 } });
    if (!searchResponse.ok) throw new Error("Research index is temporarily unavailable");
    const searchData = await searchResponse.json() as { esearchresult?: { idlist?: string[] } };
    const ids = searchData.esearchresult?.idlist ?? [];
    if (!ids.length) return NextResponse.json({ items: [], updatedAt: new Date().toISOString(), source: "PubMed" });

    const summaryUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");
    summaryUrl.search = new URLSearchParams({ db: "pubmed", id: ids.join(","), retmode: "json" }).toString();
    const summaryResponse = await fetch(summaryUrl, { next: { revalidate: 86400 } });
    if (!summaryResponse.ok) throw new Error("Research summaries are temporarily unavailable");
    const summaryData = await summaryResponse.json() as { result?: { uids?: string[]; [key: string]: unknown } };
    const result = summaryData.result ?? {};
    const items = (result.uids ?? []).map((id) => {
      const item = result[id] as PubMedSummary | undefined;
      return item ? {
        id,
        title: item.title || "Dental research publication",
        date: item.pubdate || "",
        journal: item.fulljournalname || item.source || "PubMed",
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      } : null;
    }).filter((item): item is NonNullable<typeof item> => Boolean(item));
    return NextResponse.json({ items, updatedAt: new Date().toISOString(), source: "PubMed" });
  } catch {
    return NextResponse.json({ error: "The dental research feed could not be refreshed. Please try again later." }, { status: 503 });
  }
}
