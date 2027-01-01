// Djedovina · reads the public land registry for every saved property: its folio and the status of the court
// files on it. Only public pages of oss.uredjenazemlja.hr, a few calls with a pause between them, under our own name.
// Caller: the database timetable only (secret header x-register-cron, checked in the database; refused when none is stored).
// The comparison with the last reading, the history note and the alert happen in the database (register_save).
import { createClient } from "npm:@supabase/supabase-js@2.112.3";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OSS = "https://oss.uredjenazemlja.hr/oss/public", UA = "Djedovina-map/1.0 (+https://app.djedovina.com)";
const rpc = async (fn: string, args = {}) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data; };
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
async function oss(path: string, body?: unknown): Promise<any> {
  await new Promise((r) => setTimeout(r, 700));
  const r = await fetch(OSS + path, { method: body ? "POST" : "GET", headers: { accept: "application/json", "content-type": "application/json", "user-agent": UA }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`the register answered ${r.status}`);
  const j = await r.json(); return j;
}
const first = (x: any) => Array.isArray(x) ? x[0] : x;
// plain text, without tax numbers
const clean = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/(OIB:?\s*)?\b\d{11}\b/g, "").replace(/\s+/g, " ").trim();
const day = (s: unknown) => s ? String(s).slice(0, 10) : null; // the register's own local date, never converted
function texts(x: any, out: string[] = []): string[] { // every entry's text, at any depth
  if (Array.isArray(x)) x.forEach((v) => texts(v, out));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (k === "description" && typeof v === "string") { const t = clean(v); if (t) out.push(t); } else texts(v, out); }
  return out;
}
const uniq = (a: string[]) => [...new Set(a)].sort();

async function run() {
  const t = await rpc("register_targets"), folios = new Map<string, any>(), rows: any[] = [], errors: string[] = [];
  const attempt = async (what: string, f: () => Promise<void>) => { try { await f(); } catch (e) { errors.push(`${what}: ${(e as Error).message}`.slice(0, 200)); } };
  for (const p of t.parcels) await attempt(`parcel ${p.parcel_no}`, async () => {
    const hit = (await oss(`/search-cad-parcels/parcel-numbers?search=${encodeURIComponent(p.parcel_no)}&municipalityRegNum=${encodeURIComponent(p.ko_code)}`)).find((x: any) => x.value1 === p.parcel_no);
    if (!hit) throw new Error("not found in the cadastre");
    const c = first(await oss("/cad/search-parcels", { parcelId: hit.key1, cadMunicipalityId: "", parcelNumber: "", possessionSheetNumber: "" }));
    const units = [c?.lrUnit, ...(c?.parcelLinks ?? []).map((l: any) => l.lrUnit)].filter((u: any) => u?.lrUnitNumber && u?.mainBookId);
    if (!units.length) throw new Error("no folio is linked to it");
    for (const u of units) folios.set(`${u.mainBookId}/${u.lrUnitNumber}`, { book: u.mainBookId, no: u.lrUnitNumber, prospect_id: p.prospect_id });
  });
  const files = new Map<string, any>(t.files.map((f: any) => [f.key, f]));
  for (const [id, f] of folios) await attempt(`folio ${f.no}`, async () => {
    const u = first(await oss(`/lr/lr-unit?mainBookId=${f.book}&lrUnitNumber=${f.no}&lrUnitId=&parcelId=&parcelNumber=&historicalOverview=false&specialExtract=false&showPlumbs=false`));
    const shares = u?.ownershipSheetB?.lrUnitShares ?? [];
    if (String(u?.lrUnitNumber) !== String(f.no) || !shares.length) throw new Error("the answer is incomplete"); // never compare half an answer
    const owners: string[] = [];
    const walk = (s: any) => { for (const o of s.lrOwners ?? []) owners.push([clean(s.description), clean(o.name)].filter(Boolean).join(" ")); (Array.isArray(s.subSharesAndEntries) ? s.subSharesAndEntries : []).forEach((x: any) => x && typeof x === "object" && walk(x)); };
    shares.forEach(walk);
    const open = (u.activePlumbs ?? []).map((x: any) => String(x.fileNumber)), plots = [...(u.possessionSheetA1?.lrParcels ?? []), ...(u.possessionSheetA1?.cadParcels ?? [])];
    rows.push({ key: `folio:${id}`, kind: "folio", prospect_id: f.prospect_id, label: `Folio ${u.lrUnitNumber}, ${clean(u.mainBookName)}`, snap: {
      owners: uniq(owners), "open files": uniq(open), "last file": u.lastDiaryNumber ?? null,
      plots: uniq(plots.map((x: any) => `${x.parcelNumber} (${x.area} m²)`)),
      entries: uniq([...texts(u.ownershipSheetB?.lrEntries), ...texts(shares.map((s: any) => s.subSharesAndEntries)), ...texts(u.possessionSheetA2)]),
      encumbrances: uniq(texts(u.encumbranceSheetC)) } });
    for (const n of uniq([...open, u.lastDiaryNumber ?? ""])) if (/^Z-\d+\/\d{4}$/.test(n)) { const key = `file:${u.institutionId}/${n}`; if (!files.has(key) && !t.closed.includes(key)) files.set(key, { key, prospect_id: f.prospect_id }); }
  });
  for (const f of files.values()) await attempt(f.key, async () => {
    const m = /^file:(\d+)\/(Z)-(\d+)\/(\d{4})$/.exec(f.key); if (!m) return;
    const s = first(await oss("/lr/file-status", { institutionId: Number(m[1]), lrFileCode: m[2], lrFileYear: m[4], lrFileOrderNumber: m[3] }));
    if (!s?.statusDescription) throw new Error("no status in the answer");
    rows.push({ key: f.key, kind: "file", prospect_id: f.prospect_id, label: `Court file ${m[2]}-${m[3]}/${m[4]}`, snap: {
      status: clean(s.statusDescription), decision: clean(s.resolutionTypeName) || null, about: clean(s.applicationContent) || null,
      received: day(s.receivingDate), decided: day(s.solvingDate), entered: day(s.executionDate), sent: day(s.fileShipmentDate) } });
  });
  return { ...(await rpc("register_save", { p_rows: rows, p_errors: errors })), read: rows.length, errors };
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return say({ error: "not found" }, 404);
  try {
    const k = req.headers.get("x-register-cron");
    if (!k || (await rpc("register_is_cron", { p_secret: k })) !== true) return say({ error: "unauthorized" }, 401);
    return say(await run());
  } catch (e) { console.error(e); return say({ error: "the reader had a problem" }, 500); }
});
