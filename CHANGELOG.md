# Changelog

## [5.0.0]
- Smart Capture: scroll position and highlighted text saved per tab
- Fuzzy search across context names, tab titles, domains and highlights
- Smart name suggestions based on the open tabs
- Colour tags (Bug, Feature, Research, Learning, Other) with filters
- One-click Markdown export
- Optional CLI Bridge (local FastAPI server) for syncing contexts to disk
- Keyboard shortcut: `Ctrl+Shift+S` / `⌘+Shift+S`

## Repo polish
- Regenerated toolbar icons from the master `icon.png`
- Fixed: elements with the `hidden` attribute (settings drawer, storage warning) were always visible because of CSS `display` rules
- Reorganised into `extension/`, `server/`, `docs/`
