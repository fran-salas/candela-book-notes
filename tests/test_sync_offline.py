"""Two simulated devices, a PC and a phone, syncing through a fake GitHub, online and offline."""

import json, hashlib, base64, threading, time
import helpers
from helpers import ok, section, finish, LIBRARY, SHOTS
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

repo = {}
commits = [0]
private = [True]
lock = threading.Lock()


class H(BaseHTTPRequestHandler):

    def log_message(s, *a):
        pass

    def out(s, c, o):
        d = json.dumps(o).encode()
        s.send_response(c)
        s.send_header("Access-Control-Allow-Origin", "*")
        s.send_header("Access-Control-Allow-Headers", "*, authorization")
        s.send_header("Access-Control-Allow-Methods", "*")
        s.send_header("Content-Length", str(len(d)))
        s.end_headers()
        s.wfile.write(d)

    def do_OPTIONS(s):
        s.out(200, {})

    def do_GET(s):
        if s.headers.get("Authorization") != "Bearer good":
            return s.out(401, {})
        p = s.path.split("?")[0]
        if p == "/repos/me/notes":
            return s.out(
                200, {"private": private[0], "default_branch": "main", "permissions": {"push": True}}
            )
        if "/git/trees/" in p:
            return (
                s.out(200, {"tree": [{"type": "blob", "path": k, "sha": v[0]} for k, v in repo.items()]})
                if repo
                else s.out(409, {})
            )
        if "/git/blobs/" in p:
            for sha, b in list(repo.values()):
                if sha == p.split("/")[-1]:
                    return s.out(200, json.loads(b))
        s.out(404, {})

    def do_PUT(s):
        j = json.loads(s.rfile.read(int(s.headers["Content-Length"])))
        k = s.path.split("/contents/")[1]
        with lock:
            cur = repo.get(k)
            if cur and cur[0] != j.get("sha") or (not cur and j.get("sha")):
                return s.out(409, {})
            b = base64.b64decode(j["content"])
            sha = hashlib.sha1(b).hexdigest()
            repo[k] = (sha, b)
            commits[0] += 1
        s.out(200, {"content": {"sha": sha}})


api = ThreadingHTTPServer(("127.0.0.1", 8200), H)
threading.Thread(target=api.serve_forever, daemon=True).start()


def serve():
    return helpers.serve("dist", 8124)


srv = serve()
U = "http://localhost:8124/"
with sync_playwright() as p:
    br = p.chromium.launch()
    errs = []

    def dev(**k):
        c = br.new_context(accept_downloads=True, **k)
        c.add_init_script("self.__API='http://127.0.0.1:8200'")
        g = c.new_page()
        g.on("pageerror", lambda e: errs.append(str(e)))
        g.on("console", lambda m: m.type == "error" and errs.append("C:" + m.text))
        g.on("dialog", lambda d: (errs.append("dialog"), d.dismiss()))
        return (c, g)

    pc, A = dev(viewport={"width": 1280, "height": 820})
    ph, P = dev(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    A.goto(U)
    A.wait_for_selector("text=Add my first book")
    A.set_input_files("#imp", LIBRARY)
    A.wait_for_selector("#map svg")
    ok(A.locator("#map [data-n]").count() == 8, "8 themes")
    A.screenshot(path=SHOTS + "p1.png")
    A.goto(U + "#options")
    A.wait_for_function("document.querySelector('#off')?.textContent.startsWith('Ready')", timeout=30000)

    def conn(g, tok="good"):
        g.goto(U + "#options")
        g.fill("[name=repo]", "https://github.com/me/notes")
        g.fill("[name=token]", tok)
        g.click("#sf button")

    conn(A, "bad")
    A.wait_for_selector("text=did not accept")
    ok(True, "wrong key message")
    private[0] = False
    A.fill("[name=token]", "good")
    A.click("#sf button")
    A.wait_for_selector("text=is public")
    ok(True, "public repo refused")
    private[0] = True
    A.click("#sf button")
    A.wait_for_selector("text=Connected to", timeout=60000)
    A.wait_for_function("document.querySelector('#sst').textContent=='Synced'", timeout=60000)
    ok(len(repo) == 43, f"pushed {len(repo)} files")
    P.goto(U)
    P.wait_for_selector("text=Add my first book")
    conn(P)
    P.wait_for_selector("text=Connected to", timeout=60000)
    P.goto(U + "#map")
    P.wait_for_selector("#map svg")
    ok("20 books" in P.inner_text("#map"), "phone received 20 books")
    P.wait_for_timeout(500)
    P.screenshot(path=SHOTS + "p2.png")
    c0 = commits[0]
    P.reload()
    P.wait_for_timeout(1500)
    ok(commits[0] == c0, "no needless uploads")
    section("service worker ready, then server gone and network off")
    P.goto(U + "#options")
    P.wait_for_function("document.querySelector('#off')?.textContent.startsWith('Ready')", timeout=30000)
    P.reload()
    P.wait_for_selector("#off")
    srv.kill()
    srv.wait()
    ph.set_offline(True)
    pc.set_offline(True)
    P.goto(U)
    P.wait_for_selector("#map svg")
    ok(True, "phone opens offline")
    P.goto(U + "#book/book-atomic/draw")
    P.wait_for_selector(".preview svg")
    P.click("text=Open and draw")
    P.wait_for_selector(".excalidraw canvas")
    P.wait_for_timeout(800)
    P.screenshot(path=SHOTS + "p3.png")
    (
        P.click("[data-testid=toolbar-rectangle]", force=True)
        if P.locator("[data-testid=toolbar-rectangle]").count()
        else P.keyboard.press("r")
    )
    P.mouse.move(60, 560)
    P.mouse.down()
    P.mouse.move(160, 640, steps=5)
    P.mouse.up()
    P.click("#done")
    P.wait_for_selector(".preview svg")
    ok(True, "draws offline")

    def add(g, t):
        g.goto(U + "#book/book-atomic/notes")
        g.click("#addnote")
        g.fill("#ctext", t)
        g.click("#csave")
        g.wait_for_selector(f"text={t}")

    add(P, "Nota del teléfono")
    add(A, "Note from the PC")
    P.goto(U + "#edit/book-atomic")
    P.click('[data-r="3"]')
    P.click("button[form=f]")
    P.wait_for_selector(".tabs")
    A.goto(U + "#book/book-atomic/summary")
    A.fill("[data-f=changed]", "PC reflection")
    A.wait_for_selector("text=Saved.")
    section("add book offline on phone w/ new topic")
    P.goto(U + "#add")
    P.fill("[name=title]", "Sapiens <b>x</b>")
    P.fill("[name=started]", "2026-12-01")
    P.fill("[name=finished]", "2026-11-01")
    P.click("button[form=f]")
    ok("before the start" in P.inner_text("#err"), "date check")
    P.fill("[name=finished]", "")
    P.click("[data-k=habits]")
    P.click("[data-k=ww2]")
    P.click("[data-new=hist]")
    P.keyboard.type("Prehistory")
    P.keyboard.press("Enter")
    P.wait_for_selector("[data-k][aria-pressed=true] >> text=Prehistory")
    P.screenshot(path=SHOTS + "p4.png")
    P.click("button[form=f]")
    P.wait_for_selector('h1:has-text("Sapiens <b>")')
    ok(True, "book added offline, html escaped")
    P.goto(U + "#map")
    ok(P.locator("#q").count() == 0, "no search bar on the map")
    P.click("nav button")
    ok(P.url.endswith("#books") and P.evaluate("document.activeElement.id") == "q", "search icon: ready to type")
    P.keyboard.type("telefono")
    ok(P.locator("#res a").count() == 1, "accent-free search")
    P.screenshot(path=SHOTS + "p5.png")
    P.click("#res a")
    P.wait_for_selector(".flash")
    ok(True, "result opens the note")
    P.reload()
    helpers.open_chapters(P)
    P.wait_for_selector("text=Nota del teléfono")
    ok(True, "survives restart offline")
    srv = serve()
    ph.set_offline(False)
    P.wait_for_timeout(3000)
    pc.set_offline(False)
    A.wait_for_timeout(5000)
    P.goto(U + "#options")
    P.click("text=Sync now")
    P.wait_for_timeout(2500)
    for g, w in ((A, "pc"), (P, "phone")):
        g.goto(U + "#book/book-atomic/notes")
        helpers.open_chapters(g)
        t = g.inner_text("#view")
        ok("Nota del teléfono" in t and "Note from the PC" in t, "both notes on " + w)
        ok(g.locator(".meta .stars").first.get_attribute("aria-label").startswith("3"), "rating on " + w)
        g.goto(U + "#book/book-atomic/summary")
        ok(g.input_value("[data-f=changed]") == "PC reflection", "reflection on " + w)
        g.goto(U + "#books")
        g.wait_for_selector(".shelves")
        ok("Sapiens" in g.inner_text(".shelves"), "new book on " + w)
        g.goto(U + "#theme/hist")
        g.wait_for_selector("#map svg")
        ok(g.locator('[aria-label="Topic Prehistory"]').count() == 1, "new topic on " + w)
    cnt = "()=>new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{q.result.transaction('big').objectStore('big').get('draw-book-atomic').onsuccess=e=>ok(e.target.result.rec.elements.filter(x=>!x.isDeleted).length)}})"
    ok(A.evaluate(cnt) == P.evaluate(cnt), f"drawing equal {A.evaluate(cnt)}")
    section("live update while the other page is open")
    A.goto(U + "#book/book-tennis/notes")
    helpers.open_chapters(A)
    P.goto(U + "#book/book-tennis/notes")
    P.click("#addnote")
    P.fill("#ctext", "Live one")
    P.click("#csave")
    P.wait_for_timeout(5500)
    A.evaluate("dispatchEvent(new Event('online'))")
    A.wait_for_selector("text=Live one", timeout=8000)
    ok(True, "open page updates")
    section("edit, delete, undo")
    A.click('.item:has-text("Live one") .more')
    A.fill(".editing textarea", "Edited one")
    A.click(".editing .s")
    A.wait_for_selector("text=Edited one")
    A.click('.item:has-text("Edited one") .more')
    A.click(".editing .d")
    A.wait_for_selector("text=Deleted.")
    ok(A.locator("text=Edited one").count() == 0, "note deleted")
    A.click("#undo")
    A.wait_for_selector("text=Edited one")
    ok(True, "undo")
    section("picture")
    A.set_input_files("#cpic", SHOTS + "p1.png")
    A.wait_for_selector("img[data-pic][src^=data]")
    ok(True, "picture added")
    section("draft")
    A.click("#addnote")
    A.fill("#ctext", "half written")
    A.reload()
    A.wait_for_selector('#addnote:has-text("Continue your note")')
    A.click("#addnote")
    ok(A.input_value("#ctext") == "half written", "draft kept")
    A.fill("#ctext", "")
    section("links")
    A.goto(U + "#book/book-tennis/notes")
    A.click("text=Link another book")
    A.fill("#lw", "Fate")
    A.fill("#lq", "pascual")
    A.click("#ll button")
    A.wait_for_selector("aside >> text=Fate")
    A.goto(U + "#book/book-pascual/notes")
    A.wait_for_selector("aside >> text=Fate")
    ok(True, "manual link both ways")
    section("themes")
    for t in ("pm", "cog", "es", "lives", "sci"):
        A.goto(U + "#theme/" + t)
        A.wait_for_selector("#map .book")
    A.click("#map .topic >> nth=0")
    A.wait_for_timeout(200)
    P.goto(U + "#theme/pm")
    P.wait_for_selector("#map .book")
    P.screenshot(path=SHOTS + "p6.png")
    A.goto(U + "#theme/pm")
    A.locator("#map .book").first.click()
    A.screenshot(path=SHOTS + "p7.png")
    P.goto(U + "#book/book-frankl/notes")
    helpers.open_chapters(P)
    P.screenshot(path=SHOTS + "p8.png")
    section("clear examples, delete book")
    A.goto(U + "#options")
    A.click("text=Clear example notes")
    A.wait_for_selector("text=Example notes cleared")
    A.goto(U + "#book/book-voss/notes")
    helpers.open_chapters(A)
    ok(A.locator(".item").count() == 0, "examples cleared")
    A.goto(U + "#book/book-tennis/notes")
    helpers.open_chapters(A)
    ok("Edited one" in A.inner_text("#tab"), "own notes stay after clearing")
    A.goto(U + "#edit/book-cloud")
    A.click("text=Delete book")
    A.wait_for_selector('text=Deleted "Cloud')
    A.click("#undo")
    A.wait_for_timeout(300)
    ok("Cloud Money" in A.inner_text(".shelves"), "book delete undone")
    section("topics page")
    A.goto(U + "#topics")
    A.fill("[data-name=habits]", "Good Habits")
    A.keyboard.press("Tab")
    A.wait_for_timeout(300)
    A.goto(U + "#theme/pm")
    ok(A.locator('[aria-label="Topic Good Habits"]').count() == 1, "topic renamed")
    section("backup")
    A.goto(U + "#options")
    with A.expect_download() as d:
        A.click("text=Save a backup")
    j = json.load(open(d.value.path()))
    ok(len(j["records"]) >= 43, "backup file")
    ok("good" not in [str(x) for x in j.values()] and '"token"' not in json.dumps(j), "no key in backup")
    A.goto(U + "#books")
    A.wait_for_selector(".shelves")
    A.screenshot(path=SHOTS + "p10.png")
    section("overflow + dark + 240 books")
    for r in [
        "map",
        "books",
        "add",
        "options",
        "topics",
        "book/book-atomic/summary",
        "book/book-prometheus/notes",
        "theme/es",
    ]:
        P.goto(U + "#" + r)
        P.wait_for_timeout(250)
        w = P.evaluate("document.documentElement.scrollWidth")
        ok(w <= 390, f"{r} fits the phone ({w})")
    big = {
        "app": "book-notes",
        "version": 1,
        "records": [
            {
                "id": f"book-z{i}",
                "type": "book",
                "title": f"Generated title number {i}",
                "author": "X",
                "topics": [
                    ["habits", "focus", "brain", "ww2", "phys", "fin", "surv", "post"][i % 8],
                    "learn",
                ],
                "rating": i % 6,
                "status": "Read",
                "ts": {"title": 5, "author": 5, "topics": 5, "rating": 5, "status": 5},
                "items": [{"id": f"z{i}-{k}", "k": "note", "text": "word " * 60, "ts": 5} for k in range(8)],
            }
            for i in range(230)
        ],
    }
    json.dump(big, open("/tmp/big.json", "w"))
    c3, C = dev(viewport={"width": 390, "height": 844}, color_scheme="dark")
    C.goto(U)
    C.wait_for_selector("#imp", state="attached")
    C.set_input_files("#imp", "/tmp/big.json")
    C.wait_for_selector("#map svg", timeout=30000)
    C.click("nav button")
    C.screenshot(path=SHOTS + "p11.png")
    ms = C.evaluate(
        "()=>{const q=document.querySelector('#q');const t=performance.now();q.value='number 22';q.dispatchEvent(new Event('input'));return performance.now()-t}"
    )
    ok(ms < 150, f"search 230 books {ms:.0f} ms")
    C.goto(U + "#theme/cog")
    C.wait_for_selector(".pager")
    C.screenshot(path=SHOTS + "p12.png")
    errs = [
        e
        for e in errs
        if "Failed to load resource" not in e
        and "ERR_INTERNET" not in e
        and ("subsetting" not in e)
        and ("unload" not in e)
    ]
    ok(not errs, "no page errors " + str(errs[:4]))
srv.kill()
finish()
