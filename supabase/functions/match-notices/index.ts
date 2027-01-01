// Djedovina · notice reader and matcher, v4 (1 Jan 2027).
// Reads the document of each new notice, keeps its text (without tax numbers) and lets the database find our plot or
// folio in it (notice_read). A notice that could not be read is tried again, up to five times, and is then marked.
// Caller: the timetable only, header x-harvest-key, compared in constant time; refused when no key is stored.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "npm:unpdf@1.2.2";
const API = "https://e-oglasna.pravosudje.hr/api/v1/court-notice", UA = "Djedovina-map/1.0 (+https://app.djedovina.com)";
function ctEq(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let d = 0; for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i]; return d === 0;
}
Deno.serve(async (req: Request) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), u = new URL(req.url);
  const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
  const { data: k } = await db.from("app_secret").select("v").eq("k", "harvest_key").maybeSingle();
  const given = req.headers.get("x-harvest-key") ?? u.searchParams.get("key") ?? "";
  if (!k?.v || !given || !ctEq(given, k.v)) return say({ error: "unauthorized" }, 401);
  const { data: todo, error } = await db.rpc("notice_todo", { p_limit: 40 });
  if (error) return say({ error: "the list could not be read" }, 500);
  const t0 = Date.now(), get = async (url: string) => {
    await new Promise((r) => setTimeout(r, 1100)); // under 5 calls in 5 seconds
    const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); return r;
  };
  let read = 0, matched = 0, empty = 0; const errors: string[] = [];
  for (const n of todo ?? []) {
    if (Date.now() - t0 > 95e3) break;
    let text = "", note: string | null = null;
    try {
      const det = await (await get(`${API}/${n.source_url.split("/").pop()}`)).json(), docs: any[] = (det?.noticeDocuments ?? []).slice(0, 3);
      if (!docs.length) note = "no document";
      for (const d of docs) {
        const pdf = await getDocumentProxy(new Uint8Array(await (await get(d.downloadUrl)).arrayBuffer()));
        text += " " + (await extractText(pdf, { mergePages: true })).text;
      }
      text = text.replace(/\b\d{11}\b/g, "").replace(/\s+/g, " ").trim().slice(0, 60000);
      if (!note && text.length < 40) note = "no text in the document (scan)";
    } catch (e) { note = "error: " + String(e).slice(0, 120); }
    const { data: hit, error: e2 } = await db.rpc("notice_read", { p_id: n.id, p_text: text, p_note: note });
    if (e2) { errors.push(e2.message.slice(0, 120)); continue; }
    if (note) { empty++; if (note.startsWith("error")) errors.push(`${n.id} ${note}`); } else read++;
    if (hit) matched++;
  }
  return say({ processed: read + empty, read, matched, empty, errors: errors.slice(0, 5) });
});
