# Architecture

```
┌────────────────────────── Chrome (Manifest V3) ──────────────────────────┐
│                                                                           │
│  popup.html / popup.css / popup.js        content.js (all pages)          │
│  ├─ UI, state, fuzzy search               └─ capture / restore helpers    │
│  ├─ chrome.tabs      → list window tabs                                   │
│  ├─ chrome.scripting → read scroll + selection from each tab              │
│  ├─ chrome.windows   → reopen a saved context                             │
│  ├─ chrome.storage.local → persist contexts                               │
│  └─ chrome.downloads → Markdown export                                    │
│                                   │ fetch (optional)                      │
└───────────────────────────────────┼───────────────────────────────────────┘
                                    ▼
                     FastAPI bridge  http://127.0.0.1:7842
                     └─ ~/.smartcontext/contexts.json
```

## Save & Freeze
1. `chrome.tabs.query({currentWindow: true})` lists every tab.
2. For each `http(s)` tab, `chrome.scripting.executeScript` returns `scrollY`, `scrollX`, `pageHeight` and the current text selection (max 500 chars).
3. The snapshot is stored in `chrome.storage.local` as one *context*.
4. If the CLI Bridge is enabled, the context is also `POST`ed to `/save`.

## Restore
1. `chrome.windows.create({url: [...]})` opens all saved URLs in a new window.
2. A `tabs.onUpdated` listener waits for each tab to finish loading (30 s timeout).
3. It scrolls to the saved position and re-wraps the saved highlight in a `<mark>` that fades out after 3 s.

## Data model
```json
{
  "id": "c_1733200000000_ab12c",
  "name": "Auth bug – login redirect",
  "tag": "bug",
  "ts": 1733200000000,
  "notes": "Snapshot of 4 tabs · 3 scroll · 2 highlights",
  "tabs": [
    { "url": "https://…", "title": "…", "favIconUrl": "…",
      "scrollY": 1240, "scrollX": 0, "pageHeight": 5200,
      "highlight": "selected text" }
  ]
}
```

## Fuzzy search
Subsequence matching: every query character must appear in order in the target. Consecutive matches earn a growing bonus, so `vct` ranks "**V**e**ct**or Databases" highly. The best score across the name, tab titles, domains and highlights decides a context's rank.

## Smart name suggestion
1. If one domain clearly dominates the open tabs → `Domain — path segment`.
2. Else the most repeated keyword across tab titles.
3. Else the active tab's title, trimmed.

## Security notes
- The bridge binds to `127.0.0.1` only.
- CORS is restricted to `chrome-extension://<32 chars>` origins, so ordinary websites cannot read your saved contexts from the local server.
- All data stays on your machine; nothing is sent to a remote server by SmartContext itself.
