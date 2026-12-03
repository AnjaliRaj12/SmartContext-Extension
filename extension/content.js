// SmartContext content script — Phase 2 Smart Capture
(() => {
  if (window.__smartContextLoaded) return;
  window.__smartContextLoaded = true;

  function capture() {
    let highlight = "";
    try {
      const sel = window.getSelection?.();
      if (sel && sel.toString) highlight = sel.toString().trim().slice(0, 500);
    } catch (_) {}
    return {
      scrollY: window.scrollY || window.pageYOffset || 0,
      scrollX: window.scrollX || window.pageXOffset || 0,
      highlight,
      pageHeight: Math.max(
        document.body?.scrollHeight || 0,
        document.documentElement?.scrollHeight || 0
      ),
      url: location.href,
      title: document.title,
    };
  }

  function restoreScroll(y) {
    try {
      window.scrollTo({ top: y, left: 0, behavior: "smooth" });
    } catch (_) {
      window.scrollTo(0, y);
    }
  }

  function findTextNode(needle) {
    if (!needle) return null;
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const p = node.parentNode;
          if (!p) return NodeFilter.FILTER_REJECT;
          const tag = p.nodeName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return NodeFilter.FILTER_REJECT;
          return node.nodeValue.includes(needle)
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_SKIP;
        },
      }
    );
    return walker.nextNode();
  }

  function restoreHighlight(text) {
    if (!text) return false;
    const snippet = text.length > 120 ? text.slice(0, 120) : text;
    const node = findTextNode(snippet) || findTextNode(text.slice(0, 40));
    if (!node) return false;
    const idx = node.nodeValue.indexOf(snippet) >= 0
      ? node.nodeValue.indexOf(snippet)
      : node.nodeValue.indexOf(text.slice(0, 40));
    if (idx < 0) return false;
    const before = node.nodeValue.slice(0, idx);
    const match = node.nodeValue.slice(idx, idx + snippet.length);
    const after = node.nodeValue.slice(idx + snippet.length);
    const mark = document.createElement("mark");
    mark.textContent = match;
    mark.style.cssText =
      "background:#fde68a;color:#111;padding:1px 2px;border-radius:3px;transition:background 1s ease,color 1s ease;";
    const frag = document.createDocumentFragment();
    if (before) frag.appendChild(document.createTextNode(before));
    frag.appendChild(mark);
    if (after) frag.appendChild(document.createTextNode(after));
    node.parentNode.replaceChild(frag, node);
    try {
      mark.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (_) {}
    setTimeout(() => {
      mark.style.background = "transparent";
      mark.style.color = "inherit";
    }, 3000);
    return true;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === "capture") {
      sendResponse(capture());
      return true;
    }
    if (msg.type === "restoreScroll") {
      restoreScroll(msg.scrollY || 0);
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === "restoreHighlight") {
      const ok = restoreHighlight(msg.text || "");
      sendResponse({ ok });
      return true;
    }
  });
})();
