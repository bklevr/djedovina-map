// Djedovina · e-Oglasna harvester, v3 (1 Jan 2027).
// Lists notices of the Split court (and the national title-correction stream) from the public e-Oglasna API
// (1000 calls an hour, 5 in 5 seconds) into `notice`. New in v3: the title "Rješenje i oglas", under which the
// Split land registry publishes its decisions, was never searched; the text read by match-notices is no longer wiped.
// Caller: the timetable only, header x-harvest-key, compared in constant time; refused when no key is stored.
// Body { "from": 20 } reads 20 pages of "Rješenje i oglas" from that page on, for catching up.
import { createClient } from "jsr:@supabase/supabase-js@2";
const API = "https://e-oglasna.pravosudje.hr/api/v1/court-notice", UA = "Djedovina-map/1.0 (+https://app.djedovina.com)";
const QUERIES: { text: string; courtCode?: string; kind: string; pages: number }[] = [
  { text: "Rješenje i oglas", courtCode: "OS ST", kind: "correction-procedure", pages: 10 },
  { text: "ispravni", courtCode: "OS ST", kind: "correction-procedure", pages: 3 },
  { text: "nasljednicima", courtCode: "OS ST", kind: "probate", pages: 3 },
  { text: "nepoznatim nasljednicima", courtCode: "OS ST", kind: "probate", pages: 3 },
  { text: "ostavin", courtCode: "OS ST", kind: "probate", pages: 3 },
  { text: "pojedinačni ispravni", kind: "correction-procedure", pages: 3 }, // national stream, market watch
];
function classify(title: string, fallback: string): string {
  const t = (title || "").toLowerCase();
  if (t.includes("ispravni")) return "correction-procedure";
  if (t.includes("nasljedni") || t.includes("ostavin")) return "probate";
  return fallback;
}
function ctEq(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let d = 0; for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i]; return d === 0;
}
Deno.serve(async (req: Request) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
  const { data: k } = await db.from("app_secret").select("v").eq("k", "harvest_key").maybeSingle();
  const given = req.headers.get("x-harvest-key") ?? new URL(req.url).searchParams.get("key") ?? "";
  if (!k?.v || !given || !ctEq(given, k.v)) return say({ error: "unauthorized" }, 401);
  const from = Number((await req.json().catch(() => null))?.from ?? -1), t0 = Date.now();
  let fetched = 0, added = 0; const errors: string[] = [];
  for (const q of from >= 0 ? QUERIES.slice(0, 1) : QUERIES) {
    for (let page = Math.max(from, 0), n = 0; n < (from >= 0 ? 20 : q.pages) && Date.now() - t0 < 100e3; page++, n++) {
      try {
        const p = new URLSearchParams({ text: q.text, page: String(page) }); if (q.courtCode) p.set("courtCode", q.courtCode);
        const res = await fetch(`${API}?${p}`, { headers: { accept: "application/json", "user-agent": UA } });
        await new Promise((r) => setTimeout(r, 1200)); // stay under 5 calls in 5 seconds
        if (!res.ok) { errors.push(`${q.text}: HTTP ${res.status}`); break; }
        const data = await res.json(), items: any[] = data?.content ?? [];
        fetched += items.length;
        const rows = items.filter((it) => it.uuid).map((it) => ({ source_url: `${API}/${it.uuid}`, court: it.court?.name ?? null, case_no: it.caseNumber ?? null,
          kind: classify(it.title, q.kind), title: it.title ?? "", published_at: String(it.datePublished ?? "").slice(0, 10) || null, expires_at: String(it.expirationDate ?? "").slice(0, 10) || null }));
        if (!rows.length) break;
        const { data: known } = await db.from("notice").select("source_url").in("source_url", rows.map((r) => r.source_url));
        const fresh = rows.length - (known?.length ?? 0);
        const { error } = await db.from("notice").upsert(rows, { onConflict: "source_url" });
        if (error) { errors.push(`${q.text}: ${error.message}`); break; }
        added += fresh;
        if (data.last || (from < 0 && fresh === 0)) break; // newest first: a page without news means the rest is known
      } catch (e) { errors.push(`${q.text}: ${String(e).slice(0, 120)}`); break; }
    }
  }
  return say({ ok: errors.length === 0, fetched, upserted: fetched, added, errors });
});
