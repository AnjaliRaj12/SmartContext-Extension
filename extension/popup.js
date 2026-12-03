const TAGS = [
  { id: "bug", label: "Bug", color: "#ef4444" },
  { id: "feature", label: "Feature", color: "#22c55e" },
  { id: "research", label: "Research", color: "#3b82f6" },
  { id: "learning", label: "Learning", color: "#f59e0b" },
  { id: "other", label: "Other", color: "#a855f7" },
];
const tagOf = (id) => TAGS.find((t) => t.id === id) || TAGS[4];

const state = {
  contexts: [],
  selectedTag: "feature",
  filter: "all",
  query: "",
  expanded: new Set(),
};

const $ = (sel) => document.querySelector(sel);

function relativeTime(ts) {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
function favicon(domain) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}
function escape(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function isCapturable(url) { return !!url && /^https?:\/\//i.test(url); }

// ===== Fuzzy search =====
function fuzzyMatch(query, target) {
  if (!query) return { score: 1, indices: [] };
  const q = query.toLowerCase();
  const t = String(target || "").toLowerCase();
  if (!t) return { score: 0, indices: [] };
  const indices = [];
  let qi = 0, streak = 0, bonus = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      indices.push(i);
      qi++;
      streak++;
      bonus += streak * 2;
    } else {
      streak = 0;
    }
  }
  if (qi < q.length) return { score: 0, indices: [] };
  const score = (q.length / t.length) * 100 + bonus;
  return { score, indices };
}
function highlightName(name, indices) {
  if (!indices || indices.length === 0) return escape(name);
  const set = new Set(indices);
  let out = "";
  let inMark = false;
  for (let i = 0; i < name.length; i++) {
    const hit = set.has(i);
    if (hit && !inMark) { out += `<mark style="background:rgba(124,58,237,0.3);color:#c4b5fd;border-radius:2px">`; inMark = true; }
    else if (!hit && inMark) { out += `</mark>`; inMark = false; }
    out += escape(name[i]);
  }
  if (inMark) out += `</mark>`;
  return out;
}

// ===== Name suggestion =====
const ACRONYMS = { api:"API", fastapi:"FastAPI", github:"GitHub", gitlab:"GitLab", npm:"npm", aws:"AWS", gcp:"GCP", ai:"AI", ml:"ML", ui:"UI", ux:"UX", css:"CSS", html:"HTML", js:"JS", ts:"TS", sql:"SQL", html5:"HTML5" };
function titleCaseWord(w) {
  if (!w) return "";
  const k = w.toLowerCase();
  if (ACRONYMS[k]) return ACRONYMS[k];
  return k.charAt(0).toUpperCase() + k.slice(1);
}
function titleCase(s) { return String(s).split(/\s+/).filter(Boolean).map(titleCaseWord).join(" "); }
const STOPWORDS = new Set(["the","a","an","of","for","and","or","to","in","on","with","docs","doc","home","page","untitled","new","tab"]);

async function suggestContextName() {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ currentWindow: true }); } catch { return null; }
  tabs = tabs.filter((t) => t && t.url && isCapturable(t.url));
  if (tabs.length === 0) return null;

  // Domain frequency
  const domCounts = {};
  for (const t of tabs) {
    const d = domainOf(t.url);
    if (!d) continue;
    domCounts[d] = (domCounts[d] || 0) + 1;
  }
  const sortedDoms = Object.entries(domCounts).sort((a, b) => b[1] - a[1]);
  if (sortedDoms.length && sortedDoms[0][1] >= 2 && sortedDoms[0][1] > (sortedDoms[1]?.[1] || 0)) {
    const dom = sortedDoms[0][0];
    const root = dom.split(".").slice(0, -1).join(".") || dom;
    const name = titleCase(root.replace(/[-_.]/g, " "));
    const sample = tabs.find((t) => domainOf(t.url) === dom);
    let seg = "";
    try {
      const p = new URL(sample.url).pathname.split("/").filter(Boolean);
      if (p.length) seg = titleCase(decodeURIComponent(p[p.length === 1 ? 0 : 1] || p[0]).replace(/[-_]/g, " "));
    } catch {}
    return seg ? `${name} — ${seg}` : name;
  }

  // Keyword frequency across titles
  const tokenCounts = {};
  const tokenInTitles = {};
  for (const t of tabs) {
    const seen = new Set();
    const toks = String(t.title || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    for (const tok of toks) {
      tokenCounts[tok] = (tokenCounts[tok] || 0) + 1;
      if (!seen.has(tok)) { tokenInTitles[tok] = (tokenInTitles[tok] || 0) + 1; seen.add(tok); }
    }
  }
  const candidates = Object.entries(tokenInTitles).filter(([, n]) => n >= 2).sort((a, b) => (tokenCounts[b[0]] - tokenCounts[a[0]]) || (b[1] - a[1]));
  if (candidates.length) return titleCaseWord(candidates[0][0]);

  // Fallback: active tab title trimmed
  const active = tabs.find((t) => t.active) || tabs[0];
  let title = String(active.title || "").trim();
  title = title.replace(/\s+[\-|·–—]\s+[^\-|·–—]+$/, "");
  const words = title.split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
  return words ? titleCase(words) : null;
}

// ===== Storage =====
async function loadContexts() {
  const data = await chrome.storage.local.get("contexts");
  state.contexts = Array.isArray(data.contexts) ? data.contexts : [];
}
async function saveContexts() {
  await chrome.storage.local.set({ contexts: state.contexts });
}
async function loadUi() {
  const data = await chrome.storage.local.get(["selectedTag", "bannerDismissed"]);
  if (data.selectedTag) state.selectedTag = data.selectedTag;
  if (data.bannerDismissed) $("#banner").classList.add("hidden");
}

// ===== Renderers =====
function renderTagDots() {
  const root = $("#tagDots");
  root.innerHTML = "";
  TAGS.forEach((t) => {
    const b = document.createElement("button");
    b.className = "tag-dot" + (state.selectedTag === t.id ? " active" : "");
    b.title = t.label;
    b.style.background = t.color;
    b.style.color = t.color;
    b.addEventListener("click", async () => {
      state.selectedTag = t.id;
      await chrome.storage.local.set({ selectedTag: t.id });
      renderTagDots();
    });
    root.appendChild(b);
  });
}

function renderFilters() {
  const root = $("#filters");
  root.innerHTML = "";
  const all = [{ id: "all", label: "All", color: "#7c3aed" }, ...TAGS];
  all.forEach((t) => {
    const b = document.createElement("button");
    const active = state.filter === t.id;
    b.className = "pill";
    b.innerHTML = (t.id !== "all" ? `<span class="pill-dot" style="background:${t.color}"></span>` : "") + escape(t.label);
    if (active) {
      b.style.borderColor = t.color + "8c";
      b.style.background = t.color + "26";
      b.style.color = t.color;
    }
    b.addEventListener("click", () => {
      state.filter = t.id;
      renderFilters();
      renderCards();
    });
    root.appendChild(b);
  });
}

function countTotals() {
  let tabs = 0, hl = 0;
  for (const c of state.contexts) {
    tabs += c.tabs.length;
    for (const t of c.tabs) if (t.highlight) hl++;
  }
  return { tabs, hl };
}

function renderStats() {
  const { tabs, hl } = countTotals();
  const time = Math.max(0.1, tabs * 0.07).toFixed(1);
  $("#statContexts").textContent = state.contexts.length;
  $("#statTabs").textContent = tabs;
  $("#statHighlights").textContent = hl;
  $("#statTime").textContent = `~${time}h`;
  $("#footContexts").textContent = state.contexts.length;
  $("#footTabs").textContent = tabs;
}

function tabRowHTML(c, t, i) {
  const dom = domainOf(t.url);
  const badges = [];
  if ((t.scrollY || 0) > 100) badges.push(`<span class="p2-pill p2-scroll">↕ ${Math.round(t.scrollY)}px</span>`);
  if (t.highlight) badges.push(`<span class="p2-pill p2-highlight">✦ highlight</span>`);
  const hlPreview = t.highlight ? `<div class="tabrow-hl">“${escape(t.highlight.slice(0, 35))}${t.highlight.length > 35 ? "…" : ""}”</div>` : "";
  return `
    <div class="tabrow">
      <div class="tabrow-head">
        <div class="tabrow-fav"><img src="${escape(favicon(dom))}" alt="" onerror="this.style.display='none'"/></div>
        <div class="tabrow-meta">
          <span class="tabrow-title">${escape(t.title || dom || t.url)}</span>
          <span class="tabrow-dom">${escape(dom)}</span>
        </div>
      </div>
      ${badges.length ? `<div class="tabrow-badges">${badges.join("")}</div>` : ""}
      ${hlPreview}
    </div>`;
}

function cardHTML(c, matchIndices) {
  const tag = tagOf(c.tag);
  const shown = c.tabs.slice(0, 3);
  const extra = c.tabs.length - shown.length;
  const favRow =
    shown
      .map((t) => `<div class="fav"><img src="${escape(favicon(domainOf(t.url)))}" alt="" onerror="this.style.display='none'"/></div>`)
      .join("") + (extra > 0 ? `<span class="more">+${extra} more</span>` : "");

  const scrollN = c.tabs.filter((t) => (t.scrollY || 0) > 100).length;
  const hlN = c.tabs.filter((t) => t.highlight).length;
  const p2 = [];
  if (scrollN) p2.push(`<span class="p2-pill p2-scroll">↕ ${scrollN} scroll</span>`);
  if (hlN) p2.push(`<span class="p2-pill p2-highlight">✦ ${hlN} highlight${hlN === 1 ? "" : "s"}</span>`);

  const open = state.expanded.has(c.id);
  const tablistInner = c.tabs.map((t, i) => tabRowHTML(c, t, i)).join("");

  return `
    <div class="card" data-id="${escape(c.id)}">
      <span class="card-stripe" style="background:${tag.color}"></span>
      <div class="card-head">
        <div class="fav-row">${favRow}</div>
        <button class="chev ${open ? "open" : ""}" data-action="toggle" data-id="${escape(c.id)}" aria-label="Toggle tabs">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>
      </div>
      <div class="card-title">${highlightName(c.name, matchIndices)}</div>
      <div class="card-meta">
        <span class="chip">${c.tabs.length} tabs</span>
        <span class="tag-chip" style="background:${tag.color}2e;color:${tag.color}">
          <span class="chip-dot"></span>${escape(tag.label)}
        </span>
        <span class="timestamp">· ${relativeTime(c.ts)}</span>
      </div>
      ${p2.length ? `<div class="p2-row">${p2.join("")}</div>` : ""}
      ${c.notes ? `<p class="notes">${escape(c.notes)}</p>` : ""}
      <div class="card-actions">
        <button class="btn-restore" data-action="restore" data-id="${escape(c.id)}">
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
          Restore
        </button>
        <button class="btn-delete" data-action="delete" data-id="${escape(c.id)}" aria-label="Delete">
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/></svg>
        </button>
      </div>
      <div class="tablist ${open ? "open" : ""}" data-list="${escape(c.id)}">
        <div class="tablist-inner">${tablistInner}</div>
      </div>
    </div>`;
}

function renderCards() {
  const root = $("#cards");
  const q = state.query.trim();
  const tagFiltered = state.contexts.filter((c) => state.filter === "all" || c.tag === state.filter);
  let items;
  if (q === "") {
    items = tagFiltered.map((c) => ({ c, score: 1, indices: [] }));
  } else {
    items = [];
    for (const c of tagFiltered) {
      const nameMatch = fuzzyMatch(q, c.name);
      const fields = [nameMatch.score];
      for (const t of c.tabs) {
        fields.push(fuzzyMatch(q, t.title).score);
        fields.push(fuzzyMatch(q, domainOf(t.url)).score);
        if (t.highlight) fields.push(fuzzyMatch(q, t.highlight).score);
      }
      const score = Math.max(...fields);
      if (score > 0) items.push({ c, score, indices: nameMatch.indices });
    }
    items.sort((a, b) => b.score - a.score);
  }
  if (items.length === 0) {
    if (q !== "") {
      root.innerHTML = `<div class="empty">No matches for "${escape(q)}" — try different keywords</div>`;
    } else {
      root.innerHTML = `<div class="empty">No contexts yet. Click <b>Save & Freeze</b> to snapshot your current window.</div>`;
    }
  } else {
    root.innerHTML = items.map(({ c, indices }) => cardHTML(c, indices)).join("");
  }
  // Storage warning
  const warn = $("#storageWarning");
  if (warn) warn.hidden = state.contexts.length < 20;
}

function renderAll() {
  renderTagDots();
  renderFilters();
  renderStats();
  renderCards();
}

// ===== Capture =====
async function captureTab(tabId) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        let highlight = "";
        try {
          const sel = window.getSelection?.();
          if (sel && sel.toString) highlight = sel.toString().trim().slice(0, 500);
        } catch (e) {}
        return {
          scrollY: window.scrollY || 0,
          scrollX: window.scrollX || 0,
          highlight,
          pageHeight: Math.max(
            document.body?.scrollHeight || 0,
            document.documentElement?.scrollHeight || 0
          ),
        };
      },
    });
    return res?.result || null;
  } catch (e) {
    return null;
  }
}

// ===== Actions =====
async function handleSave() {
  const input = $("#nameInput");
  const btn = $("#saveBtn");
  const btnText = $("#saveBtnText");
  const name = input.value.trim();
  if (!name) { input.focus(); return; }

  btn.disabled = true;
  btnText.textContent = "Capturing…";

  const tabs = await chrome.tabs.query({ currentWindow: true });
  const out = [];
  let scrollCount = 0, hlCount = 0;

  for (const t of tabs) {
    if (!t.url) continue;
    const base = { url: t.url, title: t.title || "", favIconUrl: t.favIconUrl };
    if (isCapturable(t.url) && t.id != null) {
      const cap = await captureTab(t.id);
      if (cap) {
        base.scrollY = cap.scrollY;
        base.scrollX = cap.scrollX;
        base.highlight = cap.highlight;
        base.pageHeight = cap.pageHeight;
        if ((cap.scrollY || 0) > 100) scrollCount++;
        if (cap.highlight) hlCount++;
      }
    }
    out.push(base);
  }

  const item = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    tag: state.selectedTag,
    tabs: out,
    notes: `Snapshot of ${out.length} tab${out.length === 1 ? "" : "s"} · ${scrollCount} scroll · ${hlCount} highlight${hlCount === 1 ? "" : "s"}`,
    ts: Date.now(),
  };
  state.contexts = [item, ...state.contexts];
  await saveContexts();
  if (state.cliBridgeEnabled) syncToCLI(item);
  input.value = "";
  btn.disabled = false;
  btnText.textContent = "Save & Freeze";
  renderAll();
  showToast(`Saved “${name}” — ${out.length} tabs, ${scrollCount} scroll · ${hlCount} highlight${hlCount === 1 ? "" : "s"}`);
}

async function handleRestore(id) {
  const c = state.contexts.find((x) => x.id === id);
  if (!c) return;
  const urls = c.tabs.map((t) => t.url).filter(Boolean);
  if (urls.length === 0) return;
  const win = await chrome.windows.create({ url: urls, focused: true });
  const wTabs = win.tabs || [];
  // Map created tabs (in order) to saved tab metadata
  const plan = wTabs.map((wt, i) => ({ tabId: wt.id, data: c.tabs[i] })).filter((p) => p.tabId && p.data);

  const pending = new Set(plan.map((p) => p.tabId));
  const planMap = new Map(plan.map((p) => [p.tabId, p.data]));

  const listener = async (tabId, info, tab) => {
    if (info.status !== "complete" || !pending.has(tabId)) return;
    pending.delete(tabId);
    const data = planMap.get(tabId);
    if (!data || !isCapturable(tab.url || "")) return;

    try {
      if ((data.scrollY || 0) > 100) {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: (y) => window.scrollTo({ top: y, left: 0, behavior: "smooth" }),
          args: [data.scrollY],
        });
      }
      if (data.highlight) {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: (text) => {
            const snippet = text.length > 120 ? text.slice(0, 120) : text;
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
              acceptNode(n) {
                if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                const p = n.parentNode;
                if (!p) return NodeFilter.FILTER_REJECT;
                const tag = p.nodeName;
                if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return NodeFilter.FILTER_REJECT;
                return n.nodeValue.includes(snippet) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
              },
            });
            const node = walker.nextNode();
            if (!node) return;
            const idx = node.nodeValue.indexOf(snippet);
            if (idx < 0) return;
            const before = node.nodeValue.slice(0, idx);
            const match = node.nodeValue.slice(idx, idx + snippet.length);
            const after = node.nodeValue.slice(idx + snippet.length);
            const mark = document.createElement("mark");
            mark.textContent = match;
            mark.style.cssText = "background:#fde68a;color:#111;padding:1px 2px;border-radius:3px;transition:background 1s,color 1s;";
            const frag = document.createDocumentFragment();
            if (before) frag.appendChild(document.createTextNode(before));
            frag.appendChild(mark);
            if (after) frag.appendChild(document.createTextNode(after));
            node.parentNode.replaceChild(frag, node);
            try { mark.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
            setTimeout(() => { mark.style.background = "transparent"; mark.style.color = "inherit"; }, 3000);
          },
          args: [data.highlight],
        });
      }
    } catch (e) {}
    if (pending.size === 0) chrome.tabs.onUpdated.removeListener(listener);
  };

  chrome.tabs.onUpdated.addListener(listener);
  setTimeout(() => {
    try { chrome.tabs.onUpdated.removeListener(listener); } catch (e) {}
  }, 30000);
}

async function handleDelete(id) {
  state.contexts = state.contexts.filter((c) => c.id !== id);
  state.expanded.delete(id);
  await saveContexts();
  renderAll();
}

async function handleToggle(id) {
  if (state.expanded.has(id)) state.expanded.delete(id);
  else state.expanded.add(id);
  renderCards();
}

// ===== CLI Bridge =====
async function checkCLIBridge() {
  try {
    const r = await fetch("http://localhost:7842/ping", { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch { return false; }
}
async function syncToCLI(context) {
  try {
    await fetch("http://localhost:7842/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(context),
    });
  } catch {}
}
async function loadFromCLI() {
  try {
    const r = await fetch("http://localhost:7842/contexts", { signal: AbortSignal.timeout(1500) });
    if (r.ok) return await r.json();
  } catch {}
  return null;
}

function setCLIStatus(connected) {
  const dot = $("#cliDot");
  const txt = $("#cliStatus");
  if (!dot || !txt) return;
  dot.classList.toggle("connected", !!connected);
  dot.classList.toggle("disconnected", !connected);
  txt.textContent = connected ? "Connected" : "Disconnected";
}

async function refreshCLIStatus() {
  if (!state.cliBridgeEnabled) { setCLIStatus(false); return false; }
  const ok = await checkCLIBridge();
  setCLIStatus(ok);
  return ok;
}

async function mergeFromCLI() {
  const remote = await loadFromCLI();
  if (!Array.isArray(remote)) return;
  const existing = new Set(state.contexts.map((c) => c.id));
  const incoming = remote.filter((c) => c && c.id && !existing.has(c.id));
  if (incoming.length === 0) return;
  state.contexts = [...incoming, ...state.contexts];
  await saveContexts();
  renderAll();
}

// ===== Markdown export =====
function buildMarkdown() {
  const now = new Date();
  const lines = [];
  lines.push(`# SmartContext Export`);
  lines.push("");
  lines.push(`*Exported: ${now.toLocaleString()}*`);
  lines.push("");
  lines.push(`*Total contexts: ${state.contexts.length}*`);
  lines.push("");
  lines.push(`---`);
  for (const c of state.contexts) {
    const tag = tagOf(c.tag);
    const hlCount = c.tabs.filter((t) => t.highlight).length;
    lines.push("");
    lines.push(`## ${c.name} [${tag.label}]`);
    lines.push("");
    lines.push(`**Saved:** ${new Date(c.ts).toLocaleString()} | **Tabs:** ${c.tabs.length} | **Highlights:** ${hlCount}`);
    lines.push("");
    lines.push(`### Resources`);
    lines.push("");
    for (const t of c.tabs) {
      const title = String(t.title || domainOf(t.url) || t.url).replace(/[\[\]]/g, "");
      lines.push(`- [${title}](${t.url})`);
      if ((t.scrollY || 0) > 100) lines.push(`  - 📍 Scroll: ${Math.round(t.scrollY)}px`);
      if (t.highlight) {
        const h = t.highlight.slice(0, 120).replace(/"/g, "'");
        lines.push(`  - 💬 "${h}"`);
      }
    }
    lines.push("");
    lines.push(`---`);
  }
  return lines.join("\n");
}

async function exportToMarkdown() {
  if (state.contexts.length === 0) {
    showToast("No contexts to export");
    return;
  }
  const btn = $("#exportBtn");
  const txt = $("#exportBtnText");
  const prev = txt?.textContent;
  if (btn) btn.disabled = true;
  if (txt) txt.textContent = "Exporting…";
  try {
    const md = buildMarkdown();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const filename = `smartcontext-export-${yyyy}-${mm}-${dd}.md`;
    await chrome.downloads.download({ url, filename, saveAs: false });
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`Exported ${state.contexts.length} contexts ✓`);
  } catch (e) {
    showToast("Export failed");
  } finally {
    if (btn) btn.disabled = false;
    if (txt) txt.textContent = prev || "Export MD";
  }
}

let toastTimer;
function showToast(text) {
  const el = $("#toast");
  $("#toastText").textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

// ===== Wire =====
document.addEventListener("DOMContentLoaded", async () => {
  await loadUi();
  await loadContexts();
  const cli = await chrome.storage.local.get("cliBridgeEnabled");
  state.cliBridgeEnabled = !!cli.cliBridgeEnabled;
  const cliToggle = $("#cliToggle");
  if (cliToggle) cliToggle.checked = state.cliBridgeEnabled;
  renderAll();

  $("#saveBtn").addEventListener("click", handleSave);
  $("#nameInput").addEventListener("keydown", (e) => { if (e.key === "Enter") handleSave(); });

  $("#searchInput").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderCards();
  });

  $("#dismissBanner").addEventListener("click", async () => {
    $("#banner").classList.add("hidden");
    await chrome.storage.local.set({ bannerDismissed: true });
  });

  // Settings drawer
  const drawer = $("#settingsDrawer");
  $("#settingsBtn")?.addEventListener("click", () => {
    if (!drawer) return;
    drawer.hidden = !drawer.hidden;
  });
  cliToggle?.addEventListener("change", async (e) => {
    state.cliBridgeEnabled = e.target.checked;
    await chrome.storage.local.set({ cliBridgeEnabled: state.cliBridgeEnabled });
    const ok = await refreshCLIStatus();
    if (ok) mergeFromCLI();
  });

  if (state.cliBridgeEnabled) {
    const ok = await refreshCLIStatus();
    if (ok) mergeFromCLI();
  } else {
    setCLIStatus(false);
  }

  $("#cards").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "restore") handleRestore(id);
    else if (action === "delete") handleDelete(id);
    else if (action === "toggle") handleToggle(id);
  });

  // Export
  $("#exportBtn")?.addEventListener("click", exportToMarkdown);

  // Name suggestion
  const nameInput = $("#nameInput");
  const sugChip = $("#nameSuggestion");
  const hideSug = () => { if (sugChip) { sugChip.hidden = true; sugChip.classList.remove("show"); } };
  nameInput?.addEventListener("focus", async () => {
    if (!sugChip || nameInput.value.trim()) return;
    const name = await suggestContextName();
    if (!name || nameInput.value.trim()) return;
    sugChip.dataset.name = name;
    sugChip.innerHTML = `💡 "${escape(name)}" — click to use`;
    sugChip.hidden = false;
    sugChip.classList.add("show");
  });
  nameInput?.addEventListener("input", () => { if (nameInput.value.length > 0) hideSug(); });
  sugChip?.addEventListener("click", () => {
    if (!sugChip.dataset.name) return;
    nameInput.value = sugChip.dataset.name;
    hideSug();
    nameInput.focus();
  });
});
