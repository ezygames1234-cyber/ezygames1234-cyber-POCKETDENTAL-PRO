import { NextResponse } from "next/server";

const categories: Record<string, string> = {
  latest: '("Dentistry"[MeSH Terms] OR dental[Title/Abstract] OR dentistry[Title/Abstract] OR "oral health"[Title/Abstract])',
  treatment: '(dentistry OR dental) AND (treatment OR implant OR endodontic OR orthodontic OR periodontic OR restorative)',
  technology: '(dentistry OR dental) AND (artificial intelligence OR 3D printing OR digital dentistry OR robotics OR imaging)',
  research: '(dentistry OR oral health) AND (clinical trial OR systematic review OR research OR guideline)',
};

type NewsItem = {
  id: string;
  title: string;
  summary: string;
  date: string;
  journal: string;
  source: string;
  url: string;
};

type PubMedSummary = {
  title?: string;
  pubdate?: string;
  fulljournalname?: string;
  source?: string;
};

function xmlText(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ").trim();
}


function publicationDate(value: string) {
  const cleaned = xmlText(value);
  if (!cleaned) return "";
  const parts = cleaned.match(/^(\d{4})(?:[-/ ]([A-Za-z]{3,}|\d{1,2}))?(?:[-/ ](\d{1,2}))?/);
  if (parts) {
    const year = Number(parts[1]);
    const monthText = parts[2];
    const day = parts[3] ? Number(parts[3]) : 1;
    let month = 1;
    if (monthText) {
      month = /^\d+$/.test(monthText)
        ? Number(monthText)
        : new Date(Date.parse(monthText.slice(0, 3) + " 1, 2000")).getMonth() + 1;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date.toISOString().slice(0, 10);
    }
  }
  const timestamp = Date.parse(cleaned);
  return Number.isNaN(timestamp) ? "" : new Date(timestamp).toISOString().slice(0, 10);
}

function todayInIndia() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}


function daysAgoInIndia(days: number) {
  const [year, month, day] = todayInIndia().split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10).replaceAll("-", "/");
}

function removeFuturePublications(items: NewsItem[]) {
  const today = todayInIndia();
  return items.filter((item) => !item.date || item.date.slice(0, 10) <= today);
}

async function getPubMed(term: string): Promise<NewsItem[]> {
  const searchUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
  searchUrl.search = new URLSearchParams({ db: "pubmed", term, retmode: "json", retmax: "7", sort: "date", datetype: "pdat", mindate: daysAgoInIndia(730), maxdate: todayInIndia().replaceAll("-", "/") }).toString();
  const searchResponse = await fetch(searchUrl, { next: { revalidate: 86400 } });
  if (!searchResponse.ok) throw new Error("PubMed unavailable");
  const searchData = await searchResponse.json() as { esearchresult?: { idlist?: string[] } };
  const ids = searchData.esearchresult?.idlist ?? [];
  if (!ids.length) return [];
  const [summaryResponse, abstractResponse] = await Promise.all([
    fetch("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?" + new URLSearchParams({ db: "pubmed", id: ids.join(","), retmode: "json" }), { next: { revalidate: 86400 } }),
    fetch("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?" + new URLSearchParams({ db: "pubmed", id: ids.join(","), retmode: "xml" }), { next: { revalidate: 86400 } }),
  ]);
  if (!summaryResponse.ok) return ids.map((id) => ({ id: "pubmed-" + id, title: "Dental research publication", summary: "Open the PubMed record for publication details.", date: "", journal: "PubMed", source: "PubMed / MEDLINE", url: "https://pubmed.ncbi.nlm.nih.gov/" + id + "/" }));
  const summaryData = await summaryResponse.json() as { result?: { uids?: string[]; [key: string]: unknown } };
  const result = summaryData.result ?? {};
  const xml = abstractResponse.ok ? await abstractResponse.text() : "";
  const abstracts = new Map<string, string>();
  for (const match of xml.matchAll(/<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/g)) {
    const id = match[1].match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1];
    const parts = [...match[1].matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((part) => xmlText(part[1]));
    if (id && parts.length) abstracts.set(id, parts.join(" ").slice(0, 480));
  }
  return (result.uids ?? []).flatMap((id) => {
    const item = result[id] as PubMedSummary | undefined;
    return item ? [{ id: "pubmed-" + id, title: xmlText(item.title || "Dental research publication"), summary: abstracts.get(id) || "Open the original record for the abstract and study details.", date: publicationDate(item.pubdate || ""), journal: item.fulljournalname || item.source || "PubMed", source: "PubMed / MEDLINE", url: `https://pubmed.ncbi.nlm.nih.gov/${id}/` }] : [];
  });
}

async function getEuropePmc(term: string): Promise<NewsItem[]> {
  const url = new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
  url.search = new URLSearchParams({ query: term + " AND FIRST_PDATE:[NOW-2Y TO NOW]", format: "json", pageSize: "7", sort: "FIRST_PDATE_D desc" }).toString();
  const response = await fetch(url, { next: { revalidate: 86400 } });
  if (!response.ok) throw new Error("Europe PMC unavailable");
  const data = await response.json() as { resultList?: { result?: Array<{ id?: string; title?: string; authorString?: string; journalTitle?: string; journalInfo?: { journal?: { title?: string } }; firstPublicationDate?: string; abstractText?: string; pmcid?: string; pmid?: string; doi?: string }> } };
  return (data.resultList?.result ?? []).flatMap((item) => {
    const id = item.pmid || item.pmcid || item.doi || item.id;
    if (!id || !item.title) return [];
    const url = item.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/` : item.pmcid ? `https://europepmc.org/articles/${item.pmcid}` : item.doi ? `https://doi.org/${item.doi}` : `https://europepmc.org/article/MED/${id}`;
    return [{ id: "epmc-" + id, title: xmlText(item.title), summary: xmlText(item.abstractText || "Open the Europe PMC record for the abstract and publication details.").slice(0, 480), date: publicationDate(item.firstPublicationDate || ""), journal: item.journalInfo?.journal?.title || item.journalTitle || "Europe PMC", source: "Europe PMC", url }];
  });
}

async function getGoogleIndiaDentalNews(): Promise<NewsItem[]> {
  const queries = ["dentistry India dental treatment research", "Indian dental technology oral health"];
  const all: NewsItem[] = [];
  for (const query of queries) {
    const feed = new URL("https://news.google.com/rss/search");
    feed.search = new URLSearchParams({ q: query, hl: "en-IN", gl: "IN", ceid: "IN:en" }).toString();
    const response = await fetch(feed, { next: { revalidate: 86400 } });
    if (!response.ok) continue;
    const xml = await response.text();
    for (const [index, match] of [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].entries()) {
      const block = match[1];
      const field = (name: string) => block.match(new RegExp(`<${name}(?:\\\\s[^>]*)?>([\\\\s\\\\S]*?)<\\\\/${name}>`, "i"))?.[1] || "";
      const title = xmlText(field("title"));
      const link = xmlText(field("link"));
      if (!title || !link.startsWith("http")) continue;
      const publisher = title.includes(" - ") ? title.split(" - ").pop() || "Google News publisher" : "Google News";
      all.push({ id: "gnews-" + link, title: title.replace(/ - [^-]+$/, ""), summary: "Open the original publisher's report for the full story and context.", date: publicationDate(field("pubDate")), journal: publisher, source: publisher + " · Google News", url: link });
      if (all.length >= 10) break;
    }
    if (all.length >= 10) break;
  }
  return all;
}

async function getIndianDentalNews(): Promise<NewsItem[]> {
  const feeds = [
    "https://in.dental-tribune.com/article-category/news/feed/",
    "https://in.dental-tribune.com/feed/",
  ];
  let lastError: unknown;
  for (const feed of feeds) {
    try {
      const response = await fetch(feed, { headers: { "User-Agent": "PocketDentalPro/1.0 (dental news reader)" }, next: { revalidate: 86400 } });
      if (!response.ok) throw new Error("Dental Tribune India feed unavailable");
      const xml = await response.text();
      const entries = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
      const items = entries.slice(0, 12).flatMap((entry, index) => {
        const block = entry[1];
        const field = (name: string) => block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"))?.[1] || "";
        const title = xmlText(field("title"));
        const link = xmlText(field("link"));
        if (!title || !/^https:\/\/in\.dental-tribune\.com\//i.test(link)) return [];
        const description = xmlText(field("description"));
        const date = xmlText(field("pubDate"));
        const guid = xmlText(field("guid")) || link || String(index);
        return [{ id: "india-" + guid, title, summary: description.slice(0, 480) || "Open the original Indian dental news report for full details.", date: publicationDate(date), journal: "Dental Tribune India", source: "Dental Tribune India", url: link }];
      });
      if (items.length) return items;
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error("Indian dental news feed unavailable");
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const region = (searchParams.get("region") || "global").toLowerCase();
  const category = (searchParams.get("category") || "latest").toLowerCase();
  if (region === "india") {
    try {
      const settled = await Promise.allSettled([getIndianDentalNews(), getGoogleIndiaDentalNews()]);
      const items = settled.flatMap((result) => result.status === "fulfilled" ? result.value : []);
      const unique = removeFuturePublications([...new Map(items.map((item) => [item.url, item])).values()])
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
      if (!unique.length) throw new Error("Indian dental news sources unavailable");
      return NextResponse.json({ items: unique, updatedAt: new Date().toISOString(), sources: ["Dental Tribune India", "Google News search from Indian publishers"], region: "india" });
    } catch {
      return NextResponse.json({ error: "Indian dental news is temporarily unavailable. Please retry shortly.", items: [], sources: ["Dental Tribune India"] }, { status: 503 });
    }
  }
  const term = categories[category] || categories.latest;
  const europeTerm = category === "latest" ? 'TITLE_ABS:(dentistry OR dental OR "oral health")' : term;
  const settled = await Promise.allSettled([getPubMed(term), getEuropePmc(europeTerm)]);
  const items = settled.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const unique = removeFuturePublications([...new Map(items.map((item) => [item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), item])).values()])
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  if (!unique.length) return NextResponse.json({ error: "Dental research sources are temporarily unavailable. Please try again later.", items: [], sources: ["PubMed / MEDLINE", "Europe PMC"] }, { status: 503 });
  return NextResponse.json({ items: unique, updatedAt: new Date().toISOString(), sources: ["PubMed / MEDLINE", "Europe PMC"], region: "global" });
}
