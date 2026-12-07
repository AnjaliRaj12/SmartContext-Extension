<div align="center">

<img src="docs/logo.png" alt="SmartContext logo" width="96" />

# SmartContext

**Freeze your browser tabs — with scroll position, highlighted text and notes — and pick up exactly where you left off.**

![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2020-F7DF1E?logo=javascript&logoColor=black)
![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)
![Version](https://img.shields.io/badge/version-5.0.0-7c3aed)

<a href="docs/screenshots/popup-main.png"><img src="docs/screenshots/popup-main.png" alt="SmartContext popup" width="360" /></a>

</div>

---

## 📌 The problem

Researching a bug, comparing tools or learning a new topic usually means 10–20 open tabs. Closing the window loses the whole mental state: *which tabs mattered, where on the page I was reading, which sentence I was looking at.* Normal bookmarks only save the URL.

## ✅ The solution

SmartContext saves a **context**: every tab in the window **plus** where you had scrolled and what text you had selected. One click later, the whole window comes back and each page scrolls to the right place and highlights your saved text.

## ✨ Features

| Feature | What it does |
|---|---|
| **Save & Freeze** | Snapshots every tab in the current window in one click |
| **Scroll memory** | Stores `scrollX/scrollY` per tab and restores it smoothly |
| **Highlight capture** | Selected text (up to 500 chars) is saved and re-highlighted on restore |
| **Fuzzy search** | Typo-tolerant search across names, tab titles, domains and highlights |
| **Colour tags** | Bug · Feature · Research · Learning · Other, with one-click filters |
| **Smart naming** | Suggests a context name from the domains/keywords of your open tabs |
| **Markdown export** | Download all contexts as a tidy `.md` file |
| **CLI Bridge (optional)** | Local FastAPI server that mirrors contexts to `~/.smartcontext/contexts.json` |
| **Keyboard shortcut** | `Ctrl+Shift+S` (Windows/Linux) · `⌘+Shift+S` (macOS) |
| **Live stats** | Contexts, tabs, highlights and an estimate of time saved |

## 🖼️ Screenshots

<table>
  <tr>
    <td align="center"><a href="docs/screenshots/popup-expanded.png"><img src="docs/screenshots/popup-expanded.png" width="260" /></a><br/><sub>Context cards with tags and scroll/highlight badges</sub></td>
    <td align="center"><a href="docs/screenshots/popup-fuzzy-search.png"><img src="docs/screenshots/popup-fuzzy-search.png" width="260" /></a><br/><sub>Fuzzy search (<code>vct</code> → “Vector Databases”)</sub></td>
    <td align="center"><a href="docs/screenshots/popup-settings.png"><img src="docs/screenshots/popup-settings.png" width="260" /></a><br/><sub>Settings – CLI Bridge toggle</sub></td>
  </tr>
</table>

> Screenshots are rendered from the real `popup.html` with sample data.

## 🚀 Quick start

### 1. Install the extension (≈ 1 minute)

```bash
git clone https://github.com/AnjaliRaj12/smartcontext.git
```

1. Open `chrome://extensions` in Chrome / Edge / Brave.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the **`extension/`** folder.
4. Pin SmartContext and press `Ctrl+Shift+S` (`⌘+Shift+S` on Mac).

### 2. (Optional) Start the CLI Bridge

```bash
cd server
pip install -r requirements.txt
python smartcontext-server.py
```

Then open the extension → ⚙️ **Settings** → enable **CLI Bridge**. The status dot turns green when connected.

## 🧭 How to use

1. Open the tabs you are working with. *(Optional: select a sentence on a page you want to remember.)*
2. Open SmartContext, type a name (or click the 💡 suggestion), pick a tag.
3. Click **Save & Freeze**.
4. Later, click **Restore** on the card — a new window opens with all tabs, scroll positions and highlights.
5. Use **Export MD** to get everything as Markdown (great for notes or sharing with an AI assistant).

## 🏗️ How it works

```
popup.js ──chrome.tabs──────────▶ list tabs in the window
         ──chrome.scripting────▶ read scroll + selection from each page
         ──chrome.storage.local▶ save the context
         ──fetch (optional)────▶ FastAPI bridge → ~/.smartcontext/contexts.json
```

Restoring opens a new window, waits for each tab to finish loading, scrolls to the saved offset and wraps the saved text in a fading `<mark>`. More detail in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 🛠️ Tech stack

- **Extension:** Vanilla JavaScript, HTML, CSS, Chrome Extension **Manifest V3** (no frameworks, no build step)
- **Bridge server:** Python 3, **FastAPI**, Pydantic, Uvicorn
- **Storage:** `chrome.storage.local` (+ JSON file via the bridge)

## 📁 Project structure

```
smartcontext/
├── extension/
│   ├── manifest.json        # MV3 config, permissions, shortcut
│   ├── popup.html           # UI markup
│   ├── popup.css            # dark theme styling
│   ├── popup.js             # state, capture, restore, search, export
│   ├── content.js           # content-script helpers (capture/restore)
│   └── icons/               # 16 / 32 / 48 / 128 px
├── server/
│   ├── smartcontext-server.py   # CLI Bridge (FastAPI)
│   └── requirements.txt
├── docs/
│   ├── ARCHITECTURE.md
│   ├── logo.png
│   └── screenshots/
├── CHANGELOG.md
├── LICENSE
└── README.md
```

## 🔌 CLI Bridge API

Base URL: `http://127.0.0.1:7842`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/ping` | Health check |
| `GET` | `/contexts` | List all saved contexts |
| `POST` | `/save` | Save a context (ignored if the `id` already exists) |
| `DELETE` | `/context/{id}` | Delete a context |
| `GET` | `/export` | Returns `{ "markdown": "…" }` |

Example:

```bash
curl http://127.0.0.1:7842/ping
# {"status":"ok","version":"2.0","service":"SmartContext Bridge"}
```

> The browser calls the bridge from the extension. CORS is restricted to `chrome-extension://…` origins, so normal web pages cannot read your data. Use `curl` for manual testing.

## 🔒 Privacy & permissions

All data stays **on your device**. SmartContext has no account, no analytics and no remote backend.

| Permission | Why it is needed |
|---|---|
| `tabs` | List the tabs in the current window |
| `scripting` + `<all_urls>` | Read scroll position and selected text; restore them later |
| `storage` | Save contexts locally |
| `windows` | Reopen a context in a new window |
| `downloads` | Save the Markdown export |

The popup displays site icons using Google's favicon service (`google.com/s2/favicons`), which means the *domain names* of saved tabs are requested from Google to draw those icons. Page contents are never sent.

## 🗺️ Roadmap

- [ ] Sync deletions to the CLI Bridge
- [ ] Import contexts from Markdown / JSON
- [ ] Per-context notes editor
- [ ] Restore into the current window (not only a new one)
- [ ] Automated tests (Jest for fuzzy search, pytest for the API)
- [ ] Chrome Web Store release
- [ ] Firefox support

## 🤝 Contributing

Issues and pull requests are welcome. For bigger changes, open an issue first to discuss what you would like to change.

## 👩‍💻 Author

**Anjali Raj** — B.Tech Computer Science student, aspiring Data Analyst.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/anjali-raj-7836a92a3) [![GitHub](https://img.shields.io/badge/GitHub-AnjaliRaj12-181717?logo=github&logoColor=white)](https://github.com/AnjaliRaj12)

Connect with me on [LinkedIn](https://www.linkedin.com/in/anjali-raj-7836a92a3).

## 📄 License

[MIT](LICENSE) © 2026 [Anjali Raj](https://www.linkedin.com/in/anjali-raj-7836a92a3)

---

<div align="center">
Built with ☕ to make “where was I?” a thing of the past.
</div>
