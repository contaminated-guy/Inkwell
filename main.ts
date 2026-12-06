import { open, save } from "@tauri-apps/plugin-dialog";
import { readDir, readTextFile, writeTextFile, mkdir, rename, exists } from "@tauri-apps/plugin-fs";
import { join, appDataDir } from "@tauri-apps/api/path";
import "./style.css";
import "./extras";

type Ch = { n: number; title: string; file: string };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let vault = localStorage.getItem("vault") || "";
let books: string[] = [], book = "", chapters: Ch[] = [], cur: Ch | null = null, chars: string[] = [];
let timer: number;
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "").trim() || "Untitled";
const fileOf = (n: number, t: string) => `Chapter-${n} - ${clean(t)}.txt`;
const toast = (m: string) => ($("toast").textContent = m);
const bookPath = (...p: string[]) => join(vault, book, ...p);

async function listBooks() {
  const e = await readDir(vault);
  books = e.filter(x => x.isDirectory && !x.name.startsWith(".")).map(x => x.name).sort();
}
async function listChapters() {
  const e = await readDir(await bookPath());
  chapters = e.filter(x => x.isFile).map(x => {
    const m = x.name.match(/^Chapter-(\d+) - (.*)\.txt$/);
    return m ? { n: +m[1], title: m[2], file: x.name } : null;
  }).filter(Boolean) as Ch[];
  chapters.sort((a, b) => a.n - b.n);
}
async function newChapter() {
  const n = (chapters.at(-1)?.n ?? 0) + 1;
  const c = { n, title: `Chapter ${n}`, file: fileOf(n, `Chapter ${n}`) };
  await writeTextFile(await bookPath(c.file), "");
  await listChapters(); await openChapter(chapters.find(x => x.n === n)!);
}
async function openBook(name: string) {
  book = name; await listChapters();
  if (!chapters.length) { await newChapter(); } else { await openChapter(chapters[0]); }
  const cf = await bookPath("characters.json");
  chars = (await exists(cf)) ? JSON.parse(await readTextFile(cf)) : [];
  renderLeft();
}
async function openChapter(c: Ch) {
  cur = c;
  $<HTMLInputElement>("title").value = c.title;
  $<HTMLTextAreaElement>("text").value = await readTextFile(await bookPath(c.file));
  words(); renderLeft(); await renderRight();
  window.dispatchEvent(new CustomEvent("inkwell:open"));
}
function words() {
  const w = $<HTMLTextAreaElement>("text").value.trim().split(/\s+/).filter(Boolean).length;
  $("wc").textContent = `${w.toLocaleString()} ${w === 1 ? "word" : "words"}`;
}
async function saveChars() { await writeTextFile(await bookPath("characters.json"), JSON.stringify(chars, null, 2)); }

function renderLeft() {
  const L = $("left"); L.replaceChildren();
  const h = (t: string) => { const e = document.createElement("h3"); e.textContent = t; L.append(e); };
  h("Books");
  for (const b of books) {
    const d = document.createElement("div"); d.className = "item" + (b === book ? " on" : ""); d.textContent = b;
    d.onclick = () => openBook(b); L.append(d);
  }
  const nb = document.createElement("input"); nb.placeholder = "New book name";
  const add = document.createElement("button"); add.textContent = "Add";
  add.onclick = async () => {
    const n = clean(nb.value); if (!nb.value.trim()) return;
    await mkdir(await join(vault, n), { recursive: true }); await listBooks(); await openBook(n);
  };
  const r = document.createElement("div"); r.className = "row"; r.append(nb, add); L.append(r);
  if (!book) return;
  h("Chapters");
  for (const c of chapters) {
    const d = document.createElement("div"); d.className = "item" + (c === cur || c.n === cur?.n ? " on" : "");
    d.textContent = `${c.n}. ${c.title}`; d.onclick = () => openChapter(c); L.append(d);
  }
  const ac = document.createElement("button"); ac.textContent = "Add chapter"; ac.onclick = newChapter; L.append(ac);
  h("Characters");
  chars.forEach((c, i) => {
    const d = document.createElement("div"); d.className = "item"; d.textContent = c + "  ✕";
    d.onclick = async () => { chars.splice(i, 1); await saveChars(); renderLeft(); }; L.append(d);
  });
  const ci = document.createElement("input"); ci.placeholder = "Name, role";
  ci.onkeydown = async e => { if (e.key === "Enter" && ci.value.trim()) { chars.push(ci.value.trim()); await saveChars(); renderLeft(); } };
  L.append(ci);
}

const SYL: Record<string, string[][]> = {
  Fantasy: [["Ael", "Thar", "Kael", "Mira", "Eld", "Syl"], ["an", "ith", "or", "wen", "dra"], ["a", "on", "is", "wyn", "eth"]],
  "Sci-fi": [["Zy", "Kor", "Vex", "Nova", "Tal", "Ori"], ["ra", "lek", "on", "ix", "ven"], ["x", "is", "a", "ar", "eon"]],
  Modern: [["Ma", "Jon", "Eli", "Sam", "Cla", "Ivy"], ["ya", "na", "ri", "dan", "lo"], ["", "h", "n", "ra", "lyn"]],
};
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
let genre = "Fantasy";
async function renderRight() {
  const R = $("right"); R.replaceChildren(); if (!cur) return;
  const h = (t: string) => { const e = document.createElement("h3"); e.textContent = t; R.append(e); };
  h("Chapter outline");
  const op = await bookPath("_notes", `outline-${cur.n}.md`);
  const out = document.createElement("textarea"); out.id = "out";
  out.value = (await exists(op)) ? await readTextFile(op) : "";
  out.oninput = () => { clearTimeout(timer); timer = window.setTimeout(async () => {
    await mkdir(await bookPath("_notes"), { recursive: true }); await writeTextFile(op, out.value); }, 600); };
  R.append(out);
  h("Name generator");
  const sel = document.createElement("select");
  for (const g of Object.keys(SYL)) { const o = new Option(g, g); o.selected = g === genre; sel.add(o); }
  sel.onchange = () => { genre = sel.value; renderRight(); };
  R.append(sel);
  const box = document.createElement("div"); box.className = "names";
  for (let i = 0; i < 8; i++) {
    const s = SYL[genre]; const n = pick(s[0]) + pick(s[1]) + pick(s[2]);
    const b = document.createElement("button"); b.textContent = n;
    b.onclick = async () => { chars.push(n); await saveChars(); renderLeft(); toast(`${n} added to characters`); };
    box.append(b);
  }
  R.append(box);
}

$("text").addEventListener("input", () => {
  words(); clearTimeout(timer);
  timer = window.setTimeout(async () => {
    if (!cur) return;
    await writeTextFile(await bookPath(cur.file), $<HTMLTextAreaElement>("text").value); toast("Saved"); window.dispatchEvent(new CustomEvent("inkwell:save"));
  }, 500);
});
$("title").addEventListener("change", async () => {
  if (!cur) return;
  const t = clean($<HTMLInputElement>("title").value), nf = fileOf(cur.n, t);
  if (nf !== cur.file) { await rename(await bookPath(cur.file), await bookPath(nf)); cur.file = nf; cur.title = t; }
  await listChapters(); renderLeft();
});
$("export").onclick = async () => {
  if (!cur) return;
  const p = await save({ defaultPath: `${book} Chapter-${cur.n} - ${cur.title}.txt`, filters: [{ name: "Text", extensions: ["txt"] }] });
  if (p) { await writeTextFile(p, $<HTMLTextAreaElement>("text").value); toast("Exported"); }
};
async function start() {
  if (!vault && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    vault = await join(await appDataDir(), "vault"); await mkdir(vault, { recursive: true }); localStorage.setItem("vault", vault);
  }
  $("vault").textContent = vault;
  if (!vault) { toast("Choose a vault folder to begin"); return; }
  await listBooks(); renderLeft();
  if (books.length) await openBook(books[0]);
}
$("pick").onclick = async () => {
  const p = await open({ directory: true });
  if (typeof p === "string") { vault = p; localStorage.setItem("vault", p); book = ""; cur = null; await start(); }
};
start();

(window as any).__inkwell = { book: () => book, chapter: () => cur, vault: () => vault };
