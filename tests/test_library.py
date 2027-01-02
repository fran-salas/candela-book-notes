"""Stats, tracks, page counts and chapter names, checked against the test library."""

import json

import helpers
from helpers import LIBRARY, finish, ok, section
from playwright.sync_api import sync_playwright

server = helpers.serve("dist", 8126)
URL = "http://localhost:8126/"
books = [r for r in json.load(open(LIBRARY))["records"] if r["type"] == "book"]

# names of the map that cover each other or leave the picture
CLASH = """()=>{
  const v=document.querySelector('#map svg').viewBox.baseVal, box=e=>{const b=e.getBBox();return [b.x,b.y+2,b.x+b.width,b.y+b.height-2]};
  const all=[...document.querySelectorAll('#map [data-n]')].map(n=>[n.getAttribute('aria-label'),[box(n.querySelector('text:not(.halo):not(.num)')),box(n.querySelector('.dot'))]]);
  const hit=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1, out=[];
  all.forEach(([n,a],i)=>{
    if(a.some(b=>b[0]<0||b[1]<0||b[2]>v.width||b[3]>v.height)) out.push(n+' is outside');
    all.slice(i+1).forEach(([m,b])=>{if(a.some(x=>b.some(y=>hit(x,y)))) out.push(n+' / '+m)});
  });
  return out}"""


def chapter(id, title, ts):
    return {"id": id, "k": "chapter", "title": title, "text": "", "ts": ts}


try:
    with sync_playwright() as p:
        page = p.chromium.launch().new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL)
        page.set_input_files("#imp", LIBRARY)
        page.wait_for_selector("#map svg")

        section("Stats")
        page.goto(URL + "#stats")
        page.wait_for_selector(".year")
        total = sum(b["pages"] for b in books if b["finished"])
        ok(f"{total:,}" in page.inner_text(".card.big"), f"total pages are {total:,}")
        for year in {b["finished"][:4] for b in books if b["finished"]}:
            pages = sum(b["pages"] for b in books if b["finished"].startswith(year))
            ok(f"{pages:,}" in page.inner_text(f'.year:has-text("{year}")'), f"{year}: {pages:,} pages")

        section("Tracks")
        page.goto(URL + "#tracks")
        page.wait_for_selector(".tcard")
        ok("4 of 4 read" in page.inner_text('.tcard:has-text("Novels")'), "finished track")
        page.click('.tcard:has-text("How the mind works")')
        page.wait_for_selector(".stops")
        ok(page.locator(".branch").count() == 2, "two branches to choose from")
        ok("7 of 8 read" in page.inner_text(".tprog"), "progress")
        ok(page.locator(".stops li.now").count() == 1, "the book being read is marked")

        section("Pages in the book form")
        page.goto(URL + "#add")
        page.fill("[name=title]", "Page test")
        page.fill("[name=pages]", "12x")
        page.click("button[form=f]")
        ok("number" in page.inner_text("#err"), "letters are refused")
        page.fill("[name=pages]", "500")
        page.click("button[form=f]")
        page.wait_for_selector(".meta")
        page.click(".meta summary")
        ok("500" in page.inner_text(".meta dl"), "pages are shown under Details")

        section("Empty a date")
        page.click("a:has-text('Edit')")
        page.fill("[name=finished]", "2026-05-05")
        page.click("button[form=f]")
        page.wait_for_selector(".meta")
        page.click(".meta summary")
        ok("5 May 2026" in page.inner_text(".meta dl"), "finish date saved")
        page.click("a:has-text('Edit')")
        page.click("[data-clear=finished]")
        ok(not page.locator("[data-clear=finished]").is_visible(), "the button goes away with the date")
        page.click("button[form=f]")
        page.wait_for_selector(".meta")
        page.click(".meta summary")
        ok("Finished" not in page.inner_text(".meta dl"), "finish date removed")
        page.reload()
        page.wait_for_selector(".meta")
        ok("Finished" not in page.locator(".meta dl").text_content(), "and it stays removed")

        section("The map is a circle and its names do not touch")
        for width in (360, 390, 1280):
            page.set_viewport_size({"width": width, "height": 800})
            for theme in ("es", "cog", "pm", "hist"):
                page.goto(URL + "#theme/" + theme)
                page.wait_for_timeout(250)
                if not page.locator("#map svg").count() or "#theme" not in page.url:
                    continue
                clash = page.evaluate(CLASH)
                ok(not clash, f"{theme} at {width} px {clash}")

        section("Chapter names and long lists")
        items = [chapter("c0", "My notes", 1), chapter("c1", "Chapter 7 · Real number", 2)]
        items += [
            {"id": f"n{i}", "k": "note", "text": f"note {i}", "chap": "c1", "ts": 10 + i} for i in range(30)
        ]
        items.append({"id": "q", "k": "quote", "text": "SHORT HEADING", "head": True, "loc": 7, "chap": "c1", "ts": 5})
        book = {"id": "book-ch", "type": "book", "title": "Numbered", "ts": {"title": 1}, "items": items}
        path = helpers.tmp("book.json")
        json.dump({"app": "book-notes", "version": 1, "records": [book]}, open(path, "w"))
        page.goto(URL + "#options")
        page.set_input_files("#imp", path)
        page.wait_for_timeout(500)
        page.goto(URL + "#book/book-ch/notes")
        page.wait_for_selector(".chapter")
        names = page.locator(".chapter h2").all_inner_texts()
        ok(names == ["Chapter 7 · Real number", "My notes"], f"numbers come from the book: {names}")
        shown = page.locator(".item:visible")
        ok(shown.count() == 0 and page.locator(".count").all_inner_texts() == ["31", "0"], "closed, with a count")
        ok(not page.locator("[data-act=editchapter]").first.is_visible(), "no summary button while closed")
        page.locator(".chead").first.click()
        ok(shown.count() == 31, "a click opens the whole chapter")
        ok(page.locator(".chapter.open .item:not(.card)").count() == 0, "every note is the same card")
        ok("SHORT HEADING" in page.locator(".card blockquote").first.inner_text(), "a heading too")
        ok("Location 7" in page.locator(".chapter.open").inner_text(), "with its place in the book")
        page.locator(".chapter.open [data-act=editchapter]").click()
        page.fill(".cedit textarea", "The main point")
        page.click(".cedit .s")
        page.wait_for_selector(".summary:visible")
        ok(shown.count() == 31, "still open after saving its summary")
        page.evaluate("scrollTo(0, 3000)")
        page.wait_for_selector("#up.on")
        page.click("#up")
        page.wait_for_function("scrollY === 0")
        ok(True, "the button goes back to the top")
        page.locator(".chapter.open h2 button").press("Enter")
        ok(shown.count() == 0, "and closes again, also with the keyboard")

        section("Chapters follow the order of the book")
        made = [
            "My notes", "Chapter 10 · Ten", "Chapter 2", "Epilogue", "Before Chapter 2", "Capítulo 3",
            "Chapter 1", "Ideas", "Introduction", "4. Four", "Chapter Five", "Part VI",
        ]  # fmt: skip
        book = {"id": "book-or", "type": "book", "title": "Ordered", "ts": {"title": 1}}
        book["items"] = [chapter(f"o{i}", name, i + 1) for i, name in enumerate(made)]
        book["items"].append({"id": "on", "k": "note", "text": "loose note", "ts": 99})
        path = helpers.tmp("book.json")
        json.dump({"app": "book-notes", "version": 1, "records": [book]}, open(path, "w"))
        page.goto(URL + "#options")
        page.set_input_files("#imp", path)
        page.wait_for_timeout(500)
        page.goto(URL + "#book/book-or/notes")
        page.wait_for_selector(".chapter")
        names = page.locator(".chapter h2").all_inner_texts()
        ok(
            names
            == [
                "Introduction", "Chapter 1", "Before Chapter 2", "Chapter 2", "Capítulo 3", "4. Four",
                "Chapter Five", "Part VI", "Chapter 10 · Ten", "Epilogue", "Ideas", "My notes",
            ],  # fmt: skip
            f"{names}",
        )
        ok(page.locator(".chapter").last.locator(".count").inner_text() == "1", "a loose note stays where it was")
        page.click("#addnote")
        page.select_option("#cchap", "+")
        page.fill("#ctitle", "Chapter 7")
        page.fill("#ctext", "late chapter")
        page.click("#csave")
        page.wait_for_selector("text=late chapter")
        names = page.locator(".chapter h2").all_inner_texts()
        ok(names.index("Chapter 7") == names.index("Part VI") + 1, "a new chapter goes to its place")

        section("Three statuses, and the tracks stay the same")
        old = {"a": "Learning pending", "b": "On hold", "c": "Read", "d": "Reading"}
        recs = [
            {"id": "book-s" + k, "type": "book", "title": "Status " + k, "status": v, "finished": "2026-02-0" + str(n + 1),
             "ts": {"title": 1, "status": 1, "finished": 1}, "items": []}
            for n, (k, v) in enumerate(old.items())
        ]  # fmt: skip
        recs.append({"id": "track-s", "type": "track", "name": "Old and new", "ts": {"name": 1, "steps": 1},
                     "steps": [{"name": "", "books": [["book-s" + k, ""] for k in old]}]})  # fmt: skip
        json.dump({"app": "book-notes", "version": 1, "records": recs}, open(path, "w"))
        page.goto(URL + "#options")
        page.set_input_files("#imp", path)
        page.wait_for_timeout(700)
        page.goto(URL + "#track/track-s")
        page.wait_for_selector(".stops")
        ok("2 of 4 read" in page.inner_text("#view"), "same progress as before")
        ok(page.locator(".stops li.done").count() == 2 and page.locator(".stops li.now").count() == 1, "same marks")
        now = {}
        for k in old:
            page.goto(URL + "#book/book-s" + k)
            page.wait_for_selector(".meta")
            now[k] = page.locator(".meta dl").text_content()
        ok("Reading" in now["a"] and "1 Feb 2026" in now["a"], "Learning pending is Reading, with its end date")
        ok("To read" in now["b"], "On hold is To read")
        page.goto(URL + "#edit/book-sa")
        ok(page.locator("[name=status] option").all_inner_texts() == ["To read", "Reading", "Read"], "three options")
        page.goto(URL + "#books")
        ok(page.locator("[data-act=filter]").all_inner_texts() == ["All", "To read", "Reading", "Read"], "and filters")

        section("Dark Mode")
        page.goto(URL + "#options")
        look = "getComputedStyle(document.body).backgroundColor"
        ok(page.is_checked("#dark") and page.evaluate(look) == "rgb(0, 0, 0)", "on by default")
        page.click("#dark")
        ok(page.evaluate(look) == "rgb(242, 242, 247)", "off: light")
        page.reload()
        page.wait_for_selector("#dark")
        ok(not page.is_checked("#dark") and page.evaluate(look) == "rgb(242, 242, 247)", "and stays light")
        page.click("#dark")
        ok(page.evaluate(look) == "rgb(0, 0, 0)", "on again")

        section("Mind map from notes")
        long = (
            "A long note that has to be wrapped over several lines so that it needs a taller box than usual. "
            * 2
        )
        book = {
            "id": "book-mm",
            "type": "book",
            "title": "Mapped",
            "ts": {"title": 1},
            "items": [
                {"id": "m1", "k": "note", "text": long, "ts": 1},
                {
                    "id": "m2",
                    "k": "note",
                    "text": "He is writing to himself, not to readers. That is why it sounds so direct.",
                    "ts": 2,
                },
            ],
        }
        json.dump({"app": "book-notes", "version": 1, "records": [book]}, open(path, "w"))
        page.goto(URL + "#options")
        page.set_input_files("#imp", path)
        page.wait_for_timeout(500)
        page.goto(URL + "#book/book-mm/summary")
        page.click("[data-act=autodraw]")
        page.wait_for_selector(".excalidraw canvas")
        page.wait_for_timeout(3000)
        page.click("#done")
        page.wait_for_selector(".preview svg")
        elements = page.evaluate(
            "new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{q.result.transaction('big')"
            ".objectStore('big').get('draw-book-mm').onsuccess=e=>ok(e.target.result.rec.elements)}})"
        )
        boxes = {e["id"]: e for e in elements}
        labels = [e for e in elements if e.get("containerId") and not e["isDeleted"]]
        inside = [
            t["y"] >= boxes[t["containerId"]]["y"]
            and t["y"] + t["height"] <= boxes[t["containerId"]]["y"] + boxes[t["containerId"]]["height"]
            for t in labels
        ]
        ok(len(labels) == 3 and all(inside), "all text fits in its boxes")

        ok(not errors, f"no page errors {errors[:3]}")
finally:
    server.kill()
finish()
