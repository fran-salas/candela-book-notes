"""Draws a mind map for every test book with the app itself and adds them to the library."""

import json, sys

sys.path.insert(0, "tests")
import helpers
from playwright.sync_api import sync_playwright

srv = helpers.serve("dist", 8123)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        g = b.new_page(viewport={"width": 1200, "height": 800})
        g.on("pageerror", lambda e: print("ERR", e))
        ex = json.load(open(helpers.LIBRARY))
        recs = [r for r in ex["records"] if r["type"] == "book"]
        g.goto("http://localhost:8123/")
        g.set_input_files("#imp", helpers.LIBRARY)
        g.wait_for_selector("#map svg")
        tracks = [r for r in ex["records"] if r["type"] == "track"]
        for r in recs:
            r.pop("drawText", None)
            r["ts"].pop("drawText", None)
            g.goto(f"http://localhost:8123/#book/{r['id']}/draw")
            g.click("text=Start from my notes")
            g.wait_for_selector(".excalidraw canvas")
            g.wait_for_timeout(3000)
            g.click("#done")
            g.wait_for_selector(".preview svg")
        out = g.evaluate(
            "()=>new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{const t=q.result.transaction(['big','recs']);const a=t.objectStore('big').getAll(),c=t.objectStore('recs').getAll();t.oncomplete=()=>ok([a.result.map(x=>x.rec),c.result.map(x=>x.rec)])}})"
        )
        txt = {r["id"]: r.get("drawText") for r in out[1] if r["type"] == "book"}
        for r in recs:
            r["drawText"] = txt[r["id"]]
            r["ts"]["drawText"] = 1
        ex["records"] = recs + tracks + out[0]
        json.dump(ex, open(helpers.LIBRARY, "w"), ensure_ascii=False)
        print(len(out[0]), "drawings")
        b.close()
finally:
    srv.kill()
