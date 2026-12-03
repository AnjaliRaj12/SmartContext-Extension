"""
SmartContext CLI Bridge Server
Run: python smartcontext-server.py
Requires: pip install fastapi uvicorn
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Any, Optional
import json, os, uvicorn
from datetime import datetime

app = FastAPI(title="SmartContext Bridge", version="1.0")

# Restrict CORS to Chrome extension origins only.
# A wildcard ("*") would let any website the user visits silently call
# this local server and exfiltrate saved browsing contexts.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)

DATA_FILE = os.path.expanduser("~/.smartcontext/contexts.json")

def load_data():
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    if not os.path.exists(DATA_FILE):
        return []
    with open(DATA_FILE) as f:
        return json.load(f)

def save_data(data):
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    with open(DATA_FILE, "w") as f:
        json.dump(data, f, indent=2)

class Context(BaseModel):
    id: str
    name: str
    tag: str
    tabs: list[Any]
    ts: int
    notes: Optional[str] = ""

@app.get("/ping")
def ping():
    return {"status": "ok", "version": "2.0", "service": "SmartContext Bridge"}

@app.get("/contexts")
def get_contexts():
    return load_data()

@app.post("/save")
def save_context(ctx: Context):
    data = load_data()
    existing_ids = {c["id"] for c in data}
    if ctx.id not in existing_ids:
        entry = ctx.dict()
        entry["savedAt"] = datetime.now().isoformat()
        data.insert(0, entry)
        save_data(data)
        return {"ok": True, "action": "saved", "id": ctx.id}
    return {"ok": True, "action": "already_exists", "id": ctx.id}

@app.delete("/context/{ctx_id}")
def delete_context(ctx_id: str):
    data = load_data()
    data = [c for c in data if c["id"] != ctx_id]
    save_data(data)
    return {"ok": True}

@app.get("/export")
def export_markdown():
    data = load_data()
    lines = ["# SmartContext Export\n"]
    for ctx in data:
        lines.append(f"## {ctx['name']} `[{ctx['tag']}]`")
        lines.append(f"*Saved: {ctx.get('savedAt', 'unknown')}*\n")
        for t in ctx.get("tabs", []):
            title = t.get("title", t.get("url", ""))
            url = t.get("url", "")
            hl = t.get("highlight", "")
            scroll = t.get("scrollY", 0)
            lines.append(f"- [{title}]({url})")
            if scroll > 100:
                lines.append(f"  - Scroll: {scroll}px")
            if hl:
                lines.append(f"  - Highlight: \"{hl[:80]}\"")
        lines.append("")
    return {"markdown": "\n".join(lines)}

if __name__ == "__main__":
    print("SmartContext Bridge running on http://localhost:7842")
    print("Press Ctrl+C to stop")
    uvicorn.run(app, host="127.0.0.1", port=7842, log_level="warning")