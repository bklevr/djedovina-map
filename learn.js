/* Briefings and guides: read, tick, comment, decide, check yourself, finish. One message goes out at the end.
   The text lives in the database (learn_get), never in this repository. */
let G = null, LIST = null, preview = false;
const slugNow = () => new URLSearchParams(location.search).get("g");
const mine = k => G.mine[k];
const SAVING = new Map();
async function keep(kind, key, value) {
  G.mine[kind + ":" + key] = value; if (preview) return;
  const k = kind + key, job = (SAVING.get(k) || Promise.resolve()).then(() => rpc("learn_save", { p_slug: G.slug, p_version: G.version, p_kind: kind, p_key: key, p_value: value })); // one at a time, in order
  SAVING.set(k, job.catch(() => {})); try { await job; } catch (e) { say(T("Not saved: ", "Nije spremljeno: ") + e.message); }
}
function block(b) {
  if (b.p) return `<p>${esc(L(b.p))}</p>`;
  if (b.h) return `<h3>${esc(L(b.h))}</h3>`;
  if (b.note) return `<p class="note">${esc(L(b.note))}</p>`;
  if (b.list || b.steps) { const t = b.steps ? "ol" : "ul"; return `<${t}>${(b.list || b.steps).map(x => `<li>${esc(L(x))}</li>`).join("")}</${t}>`; }
  if (b.table) return `<div class="tw"><table><thead><tr>${b.table.head.map(x => `<th scope="col">${esc(L(x))}</th>`).join("")}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map(x => `<td>${esc(L(x))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  if (b.link && /^(https:\/\/|\/)/.test(b.link.url)) return `<p><a class="btn" href="${esc(b.link.url)}" target="_blank" rel="noopener">${esc(L(b.link.text))}</a></p>`;
  return "";
}
const qBox = (x, name, set) => `<fieldset style="border:0;padding:0;margin:0 0 16px"><legend style="font-weight:600;padding:0;margin-bottom:8px">${esc(L(x.q))}</legend>${x.options ? x.options.map((o, i) => `<label class="c${String(set) === String(i + 1) ? " on" : ""}"><input type="radio" name="${name}${esc(x.id)}" value="${i + 1}"${String(set) === String(i + 1) ? " checked" : ""}><span>${esc(L(o))}</span></label>`).join("") : `<textarea data-a="${esc(x.id)}" maxlength="3000" aria-label="${esc(L(x.q))}">${esc(set || "")}</textarea>`}<div data-r="${esc(x.id)}" class="small"></div></fieldset>`;
function progress() { const n = G.body.sections.length, t = G.body.sections.filter(s => mine("tick:" + s.id) === true).length; $("pt").textContent = T(`${t} of ${n} parts read`, `Pročitano dijelova: ${t} od ${n}`); $("pb").style.width = 100 * t / n + "%"; }
function draw() {
  const b = G.body, s = mine("quiz:score"), done = mine("done:all");
  document.title = L(b.title);
  $("main").className = "read";
  $("main").innerHTML = `${preview ? `<p class="note">${T("Preview. Nothing is saved.", "Pretpregled. Ništa se ne sprema.")}</p>` : `<p class="small" style="margin:0"><a href="/learn">${T("All briefings", "Svi pregledi")}</a></p>`}
    <div><h1>${esc(L(b.title))}</h1><p class="soft" style="margin-top:6px">${preview ? "" : day(G.at) + ` · ${T("edition", "izdanje")} ${G.version}`}${b.minutes ? ` · ${T(`about ${b.minutes} minutes`, `oko ${b.minutes} minuta`)}` : ""}</p>${b.intro ? `<p>${esc(L(b.intro))}</p>` : ""}<div class="bar"><i id="pb"></i></div><p class="small soft" id="pt" style="margin-top:6px"></p></div>
    ${b.sections.map(x => `<section class="card" id="s-${esc(x.id)}"><h2>${esc(L(x.title))}</h2>${(x.blocks || []).map(block).join("")}
      <label class="c${mine("tick:" + x.id) === true ? " on" : ""}"><input type="checkbox" data-t="${esc(x.id)}"${mine("tick:" + x.id) === true ? " checked" : ""}><span>${T("Read, and it is clear to me", "Pročitano i jasno mi je")}</span></label>
      <details${mine("comment:" + x.id) ? " open" : ""}><summary style="cursor:pointer;min-height:36px">${T("I would change something, or I have a question", "Nešto bih promijenila ili imam pitanje")}</summary><textarea data-m="${esc(x.id)}" maxlength="3000" aria-label="${T("Comment", "Komentar")}">${esc(mine("comment:" + x.id) || "")}</textarea></details></section>`).join("")}
    ${b.questions?.length ? `<section class="card"><h2>${T("Your view", "Vaše mišljenje")}</h2><p class="soft">${T("Skip what does not concern you.", "Preskočite što se vas ne tiče.")}</p>${b.questions.map(x => qBox(x, "a-", mine("answer:" + x.id))).join("")}</section>` : ""}
    ${b.quiz?.length ? `<section class="card"><h2>${T("Quick check", "Kratka provjera")}</h2><p class="soft">${T("You can try as often as you like.", "Možete pokušati koliko god puta želite.")}</p><form id="quiz">${b.quiz.map(x => qBox(x, "q-", null)).join("")}<button class="go">${T("Check my answers", "Provjeri odgovore")}</button></form><p id="score" class="${s ? "ok" : ""}" style="margin-top:12px" role="status">${s ? scoreText(s) : ""}</p></section>` : ""}
    <section class="card"><h2>${T("Finished?", "Gotovo?")}</h2><label class="f">${T("Anything else for David? Leave it empty if not.", "Još nešto za Davida? Ako nema, ostavite prazno.")}<textarea data-m="general" maxlength="3000">${esc(mine("comment:general") || "")}</textarea></label>
      <p class="small soft" style="margin-top:8px">${T("Your answers are saved as you go. David gets one message when you finish.", "Odgovori se spremaju usput. David dobiva jednu poruku kad završite.")}</p>
      <button class="go" id="fin"${preview ? " disabled" : ""}>${done ? T("Send again", "Pošalji ponovno") : T("I am finished, send to David", "Gotovo, pošalji Davidu")}</button><p id="finm" class="${done ? "ok" : ""}" style="margin-top:12px" role="status">${done ? T("Sent. Thank you.", "Poslano. Hvala.") : ""}</p></section>
    ${G.owner && !preview ? owner() : ""}`;
  progress();
}
const scoreText = s => T(`First try ${s.first} of ${s.of}, best ${s.best} of ${s.of}`, `Prvi pokušaj ${s.first} od ${s.of}, najbolji ${s.best} od ${s.of}`);
function owner() {
  const by = {}; for (const r of G.replies || []) if (r.version === G.version) (by[r.email] ||= []).push(r);
  const name = (k, id) => { const x = k === "comment" ? G.body.sections.find(s => s.id === id) : (G.body.questions || []).find(s => s.id === id); return x ? L(x.title || x.q) : id === "general" ? T("Anything else", "Još nešto") : id; };
  const val = r => { const x = r.kind === "answer" && (G.body.questions || []).find(s => s.id === r.key); return x?.options ? L(x.options[r.value - 1]) : String(r.value); };
  return `<section class="card"><h2>${T("Answers (only you see this)", "Odgovori (vidite samo vi)")}</h2>${Object.entries(by).map(([e, rs]) => `<h3>${esc(e)}</h3><p class="small soft">${T("Parts read", "Pročitano dijelova")}: ${rs.filter(r => r.kind === "tick" && r.value === true).length}/${G.body.sections.length}${rs.filter(r => r.kind === "quiz").map(r => " · " + scoreText(r.value)).join("")} · ${rs.some(r => r.kind === "done") ? T("finished", "gotovo") : T("not finished", "nije gotovo")}</p><ul>${rs.filter(r => ["comment", "answer"].includes(r.kind) && r.value).map(r => `<li><b>${esc(name(r.kind, r.key))}</b>: ${esc(val(r))}</li>`).join("")}</ul>`).join("") || `<p class="soft">${T("Nobody has answered yet.", "Još nema odgovora.")}</p>`}
    <h3>${T("Who can read this edition", "Tko može čitati ovo izdanje")}</h3><p>${G.readers.length ? G.readers.map(esc).join(", ") : T("Only you.", "Samo vi.")}</p>${(G.people || []).filter(p => !G.readers.includes(p)).map(p => `<button data-open="${esc(p)}">${T("Open to ", "Otvori za: ")}${esc(p)}</button>`).join(" ")}</section>`;
}
document.addEventListener("change", e => {
  const t = e.target; if (t.id === "nf" && t.files[0]) { t.files[0].text().then(x => { $("nj").value = x; say(T("Loaded. Press Preview.", "Učitano. Pritisnite Pretpregled.")); }); return; }
  if (!G) return;
  if (t.dataset.t) { keep("tick", t.dataset.t, t.checked); t.closest("label").classList.toggle("on", t.checked); progress(); }
  if (t.dataset.m) keep("comment", t.dataset.m, t.value.trim());
  if (t.dataset.a) keep("answer", t.dataset.a, t.value.trim());
  if (t.type === "radio") { t.closest("fieldset").querySelectorAll("label.c").forEach(l => l.classList.toggle("on", l.contains(t))); if (t.name.startsWith("a-")) keep("answer", t.name.slice(2), +t.value); }
});
document.addEventListener("submit", async e => {
  if (e.target.id !== "quiz") return; e.preventDefault(); if (preview) return;
  const a = {}; for (const x of G.body.quiz) { const r = e.target.querySelector(`input[name="q-${CSS.escape(x.id)}"]:checked`); if (!r) return say(T("Answer every question first", "Najprije odgovorite na sva pitanja")); a[x.id] = +r.value; }
  const r = await tryIt(() => rpc("learn_check", { p_slug: G.slug, p_version: G.version, p_answers: a })); if (!r) return;
  for (const x of G.body.quiz) { const m = r.each[x.id], d = e.target.querySelector(`[data-r="${CSS.escape(x.id)}"]`); d.className = "small " + (m.ok ? "" : "bad"); d.textContent = (m.ok ? T("Right. ", "Točno. ") : T("The right answer: ", "Točan odgovor: ") + L(x.options[m.right - 1]) + ". ") + L(m.why); }
  $("score").className = "ok"; $("score").textContent = T(`${r.right} of ${r.of} right`, `Točno ${r.right} od ${r.of}`);
});
document.addEventListener("click", async e => {
  if (e.target.dataset.open) { const p = e.target.dataset.open; if (confirm(T("Let this person read this edition: ", "Ova osoba može čitati izdanje: ") + p) && await tryIt(() => rpc("learn_open", { p_slug: G.slug, p_version: G.version, p_readers: [p], p_due: null }).then(() => true))) location.reload(); return; }
  if (e.target.id === "fin") { const b = e.target; b.disabled = true; document.activeElement?.blur?.(); await Promise.all(SAVING.values()); if (await tryIt(() => rpc("learn_save", { p_slug: G.slug, p_version: G.version, p_kind: "done", p_key: "all", p_value: true }).then(() => true))) { $("finm").className = "ok"; $("finm").textContent = T("Sent. Thank you.", "Poslano. Hvala."); } b.disabled = false; }
  if (e.target.id === "pv" || e.target.id === "pub") {
    let d; try { d = JSON.parse($("nj").value); if (!d.slug || !d.body?.title?.en || !d.body.sections?.length) throw new Error("slug, body.title.en, body.sections"); } catch (x) { return say("JSON: " + x.message); }
    const html = $("main").innerHTML, text = $("nj").value;
    if (e.target.id === "pv") { preview = true; G = { slug: d.slug, version: 0, mine: {}, body: d.body }; draw(); $("main").insertAdjacentHTML("afterbegin", `<button id="back">${T("Back", "Natrag")}</button>`); $("back").onclick = () => { preview = false; G = null; $("main").className = ""; $("main").innerHTML = html; $("nj").value = text; }; scrollTo(0, 0); return; }
    if (!confirm(T("Put this edition live for: ", "Objaviti izdanje za: ") + (d.readers || []).join(", "))) return;
    const v = await tryIt(() => rpc("learn_publish", { p_slug: d.slug, p_kind: d.kind || "briefing", p_body: d.body, p_readers: d.readers || [], p_due: d.due || null })); if (v) location.href = "/learn?g=" + encodeURIComponent(d.slug);
  }
});
enter(async () => {
  const g = slugNow();
  if (g) { G = await rpc("learn_get", { p_slug: g }); if (!G?.slug) throw new Error(T("This briefing does not exist.", "Taj pregled ne postoji.")); return draw(); }
  LIST = await rpc("learn_list");
  $("main").innerHTML = `<h1>${T("Briefings and guides", "Pregledi i upute")}</h1>${LIST.guides.map(x => `<a class="card" style="text-decoration:none;color:inherit;display:block" href="/learn?g=${encodeURIComponent(x.slug)}"><h2 style="margin-bottom:4px">${esc(L(x.title))}</h2><span class="soft">${day(x.at)} · ${T("edition", "izdanje")} ${x.version} · ${x.done ? T("finished", "gotovo") : T(`${x.ticks} of ${x.sections} parts read`, `pročitano ${x.ticks} od ${x.sections}`)}${x.due && !x.done ? ` · ${T("please read by", "pročitati do")} ${day(x.due)}` : ""}</span>${(x.readers || []).filter(r => r.email !== LIST.me).map(r => `<span class="small soft" style="display:block">${esc(r.email)}: ${r.done ? T("finished", "gotovo") + " " + day(r.done) : T("not finished", "nije gotovo")}</span>`).join("")}</a>`).join("") || `<p class="soft">${T("Nothing to read at the moment.", "Trenutačno nema ništa za čitanje.")}</p>`}
    ${LIST.owner ? `<details class="card"><summary style="cursor:pointer;font-weight:600">${T("New edition", "Novo izdanje")}</summary><p class="soft small" style="margin-top:10px">${T("Claude fills this in. Preview it, then put it live.", "Ovo popunjava Claude. Pregledajte pa objavite.")}</p><label class="f">${T("From a file", "Iz datoteke")}<input type="file" id="nf" accept=".json,application/json"></label><br><textarea id="nj" aria-label="JSON" style="min-height:150px;font-family:monospace;font-size:13px"></textarea><div class="row" style="margin-top:10px"><button id="pv">${T("Preview", "Pretpregled")}</button><button id="pub" class="go">${T("Put live", "Objavi")}</button></div></details>` : ""}`;
});
head(T("Briefings", "Pregledi"), `<a href="/">${T("Map", "Karta")}</a><a href="/office">Temelj Office</a>`);
