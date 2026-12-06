import { readDir, readTextFile, writeTextFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { join } from "@tauri-apps/api/path";
import { openUrl } from "@tauri-apps/plugin-opener";

const W = window as any;
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const textEl = () => $("text") as HTMLTextAreaElement;
const toast = (m: string) => ($("toast").textContent = m);
const ls = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || "") ?? d; } catch { return d; } };

// ---------------- Plugin API ----------------
const handlers: Record<string, Function[]> = {};
const commands: { name: string; fn: () => void }[] = [];
const panels: { title: string; render: (el: HTMLElement) => void }[] = [];
const loaded: string[] = [];
const ctx = () => ({ book: W.__inkwell?.book(), chapter: W.__inkwell?.chapter(), text: textEl().value });
const emit = (ev: string) => (handlers[ev] || []).forEach(f => { try { f(ctx()); } catch (e) { console.error(e); } });
export const api = {
  on(ev: string, fn: Function) { (handlers[ev] ||= []).push(fn); },
  addCommand(name: string, fn: () => void) { commands.push({ name, fn }); renderPlugins(); },
  addPanel(title: string, render: (el: HTMLElement) => void) { panels.push({ title, render }); renderPlugins(); },
  getText: () => textEl().value,
  setText(t: string) { textEl().value = t; textEl().dispatchEvent(new Event("input")); },
  getContext: ctx, toast, openUrl,
  copy: (t: string) => navigator.clipboard.writeText(t),
  fetch: (u: string, o?: RequestInit) => fetch(u, o),
};
W.inkwellApi = api;
let t1: number;
textEl().addEventListener("input", () => { emit("wordcount"); clearTimeout(t1); });
window.addEventListener("inkwell:save", () => emit("save"));
window.addEventListener("inkwell:open", () => emit("chapteropen"));

const SAMPLE = `// Sample plugin: adds a "Show word count" command.
api.addCommand("Show word count", () => {
  const n = api.getText().trim().split(/\\s+/).filter(Boolean).length;
  api.toast("This chapter has " + n + " words");
});
api.on("save", () => console.log("Saved", api.getContext().chapter?.title));
`;
async function loadPlugins() {
  const vault = W.__inkwell?.vault(); if (!vault) return;
  const dir = await join(vault, "_plugins");
  if (!(await exists(dir))) { await mkdir(dir, { recursive: true }); await writeTextFile(await join(dir, "sample.js"), SAMPLE); }
  loaded.length = 0; commands.length = 0; panels.length = 0;
  for (const f of await readDir(dir)) {
    if (!f.isFile || !f.name.endsWith(".js")) continue;
    try { new Function("api", await readTextFile(await join(dir, f.name)))(api); loaded.push(f.name); }
    catch (e) { loaded.push(f.name + " (error: " + (e as Error).message + ")"); }
  }
  renderPlugins();
}
function renderPlugins() {
  const box = document.getElementById("plug-body"); if (!box) return;
  box.replaceChildren();
  const p = document.createElement("p"); p.className = "muted";
  p.textContent = "Put .js files in the _plugins folder of your vault. Loaded: " + (loaded.join(", ") || "none"); box.append(p);
  for (const c of commands) { const b = document.createElement("button"); b.textContent = c.name; b.onclick = c.fn; box.append(b, " "); }
  for (const pn of panels) { const h = document.createElement("h3"); h.textContent = pn.title; const d = document.createElement("div"); box.append(h, d); pn.render(d); }
}

// ---------------- Dialog helper ----------------
function addDialog(label: string, title: string, build: (body: HTMLElement) => void, bodyId?: string) {
  const d = document.createElement("dialog");
  const x = document.createElement("button"); x.className = "x"; x.textContent = "Close"; x.onclick = () => d.close();
  const h = document.createElement("h2"); h.textContent = title;
  const body = document.createElement("div"); if (bodyId) body.id = bodyId;
  d.append(x, h, body); document.body.append(d);
  const b = document.createElement("button"); b.textContent = label;
  b.onclick = () => { build(body); d.showModal(); };
  document.querySelector("header")!.insertBefore(b, $("export"));
}
const mk = <K extends keyof HTMLElementTagNameMap>(t: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(t), props);

// ---------------- AI panel ----------------
type Cfg = { provider: string; model: string; key: string; url: string };
const cfg = (): Cfg => ({ provider: "anthropic", model: "claude-sonnet-5-5", key: "", url: "http://localhost:11434", ...ls("ai", {}) });
async function ask(prompt: string): Promise<string> {
  const c = cfg(); const sys = "You are a helpful writing assistant for a fiction author.";
  if (c.provider === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model: c.model, max_tokens: 1000, system: sys, messages: [{ role: "user", content: prompt }] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.statusText);
    return j.content.map((x: any) => x.text || "").join("");
  }
  if (c.provider === "openai") {
    const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + c.key }, body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: sys }, { role: "user", content: prompt }] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.statusText);
    return j.choices[0].message.content;
  }
  const r = await fetch(c.url.replace(/\/$/, "") + "/api/generate", { method: "POST", body: JSON.stringify({ model: c.model, prompt: sys + "\n\n" + prompt, stream: false }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j.response;
}
addDialog("AI", "AI assistant (optional)", body => {
  body.replaceChildren(); const c = cfg();
  const prov = mk("select"); for (const [v, l] of [["anthropic", "Anthropic"], ["openai", "OpenAI"], ["ollama", "Ollama (local, offline)"]]) { const o = new Option(l, v); o.selected = v === c.provider; prov.add(o); }
  const model = mk("input", { value: c.model, placeholder: "Model name" });
  const key = mk("input", { type: "password", value: c.key, placeholder: "API key (stays on this device)" });
  const url = mk("input", { value: c.url, placeholder: "Ollama URL" });
  const save = () => localStorage.setItem("ai", JSON.stringify({ provider: prov.value, model: model.value, key: key.value, url: url.value }));
  [prov, model, key, url].forEach(e => e.addEventListener("change", save));
  const prompt = mk("textarea", { placeholder: "Ask for ideas, names, or feedback…" });
  const useText = mk("input", { type: "checkbox" }); const lab = mk("label"); lab.append(useText, " Include this chapter’s text");
  const out = mk("div", { className: "out" });
  const run = async (p: string) => { save(); out.textContent = "Thinking…"; try { out.textContent = await ask(useText.checked ? p + "\n\nChapter text:\n" + textEl().value : p); } catch (e) { out.textContent = "Error: " + (e as Error).message; } };
  const go = mk("button", { textContent: "Ask", className: "pri", onclick: () => run(prompt.value) });
  const names = mk("button", { textContent: "Suggest 10 names", onclick: () => run("Suggest 10 character names for a story. Genre/context: " + (prompt.value || "fantasy") + ". Return only the names, one per line.") });
  const ins = mk("button", { textContent: "Insert at end of chapter", onclick: () => api.setText(api.getText() + "\n\n" + out.textContent) });
  body.append(prov, model, key, url, prompt, lab, mk("div", { className: "row" }), go, " ", names, " ", ins, out);
});

// ---------------- Publish helper ----------------
const defaultSites = [{ name: "Royal Road", url: "https://www.royalroad.com" }, { name: "Wattpad", url: "https://www.wattpad.com" }, { name: "Webnovel", url: "https://www.webnovel.com" }];
addDialog("Publish", "Publish chapter", body => {
  body.replaceChildren(); const sites: { name: string; url: string }[] = ls("sites", defaultSites);
  body.append(mk("p", { className: "muted", textContent: "Copies the current chapter and opens the site so you can paste it into its editor. Fully automatic upload is only possible with a plugin for a specific site." }));
  sites.forEach((s, i) => {
    const row = mk("div", { className: "row" });
    row.append(mk("button", { textContent: "Copy & open " + s.name, onclick: async () => { await navigator.clipboard.writeText(textEl().value); await openUrl(s.url); toast("Chapter copied. Paste it into " + s.name); } }),
      mk("button", { textContent: "Remove", onclick: () => { sites.splice(i, 1); localStorage.setItem("sites", JSON.stringify(sites)); body.replaceChildren(); } }));
    body.append(row);
  });
  const n = mk("input", { placeholder: "Site name" }), u = mk("input", { placeholder: "https://…" });
  body.append(n, u, mk("button", { textContent: "Add site", onclick: () => { if (n.value && u.value.startsWith("http")) { sites.push({ name: n.value, url: u.value }); localStorage.setItem("sites", JSON.stringify(sites)); toast("Site added. Reopen Publish to see it."); } } }));
});

// ---------------- Plugins dialog ----------------
addDialog("Plugins", "Plugins", () => { loadPlugins(); }, "plug-body");
setTimeout(loadPlugins, 800);
