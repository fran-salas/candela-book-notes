"""Stats, tracks, page counts and chapter names, checked against the test library."""

import json

import helpers
from helpers import LIBRARY, finish, ok, section
from playwright.sync_api import sync_playwright

server = helpers.serve("dist", 8126)
URL = "http://localhost:8126/"
books = [r for r in json.load(open(LIBRARY))["records"] if r["type"] == "book"]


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
        page.click("#f button.pri")
        ok("number" in page.inner_text("#err"), "letters are refused")
        page.fill("[name=pages]", "500")
        page.click("#f button.pri")
        page.wait_for_selector(".meta")
        page.click(".meta summary")
        ok("500" in page.inner_text(".meta dl"), "pages are shown under Details")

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
        ok(names == ["My notes", "Chapter 7 · Real number"], f"numbers come from the book: {names}")
        shown = page.locator(".item:visible")
        ok(shown.count() == 0 and page.locator(".count").all_inner_texts() == ["0", "31"], "closed, with a count")
        ok(not page.locator("[data-act=editchapter]").first.is_visible(), "no summary button while closed")
        page.locator(".chead").nth(1).click()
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
