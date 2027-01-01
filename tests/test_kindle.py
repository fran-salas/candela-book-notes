"""Kindle import: right book, right chapter, no duplicates. All highlights here are invented."""

import json

import helpers
from helpers import SHOTS, finish, ok, section
from playwright.sync_api import sync_playwright

server = helpers.serve("dist", 8127)
URL = "http://localhost:8127/"


def clip(title, text, loc, page=None, kind="Your Highlight", end=None):
    where = f"on page {page} | Location" if page else "at location"
    return f"{title}\r\n- {kind} {where} {loc}-{end or loc + 2} | Added on Friday, 3 April 2026 10:14:55\r\n\r\n{text}\r\n"


def book(id, title, author, items=()):
    return {
        "id": id,
        "type": "book",
        "title": title,
        "author": author,
        "topics": [],
        "items": list(items),
        "ts": {"title": 1, "author": 1, "topics": 1},
    }


def save(name, text):
    path = helpers.tmp(name)
    open(path, "w", encoding="utf-8", newline="").write(text)
    return path


RIVER = "The Patient River: How Water Shapes a Country (Marsh, Elena, PhD;Tom Hale)"
GARDEN = "A Garden for You (Oren Pike)"
STARS = "El mapa de las estrellas (Spanish Edition) (Lucía Campo)"
NEW = "Small Engines, Second Edition (Ada Bloom)"
LONG = "Water always looks for the lowest place, and that is its whole strategy."
clips = [
    clip(RIVER, "A line before any chapter was highlighted in this book.", 20, 2),
    clip(RIVER, "CHAPTER 1 WHERE WATER BEGINS", 100, 8),
    clip(GARDEN, "Weeding is a way of paying attention to what you planted.", 300, 20),
    clip(RIVER, "Water always looks for the lowest place", 140, 10),
    clip(RIVER, LONG, 140, 10),
    clip(RIVER, "CHAPTER 2 THE BEND", 400, 30),
    clip(RIVER, "A bend is a river changing its mind slowly.", 420, 31),
    clip(RIVER, "2. Look at both banks before you cross", 430, 32),
    clip(RIVER, "My own thought about bends", 421, 31, "Your Note"),
    clip(RIVER, "", 425, 31, "Your Bookmark"),
    clip(RIVER, "Chapter 2 explains why floods are useful, I think.", 440, 33),
    "\ufeff"
    + STARS
    + "\r\n- Tu subrayado en la página 12 | posición 180-182 | Añadido el lunes, 3 de noviembre de 2025 0:38:47\r\n\r\nCapítulo  1  La noche\r\n",
    STARS
    + "\r\n- Tu subrayado en la página 13 | posición 190-192 | Añadido el lunes, 3 de noviembre de 2025 0:38:47\r\n\r\nLas estrellas no se mueven, nos movemos nosotros.\r\n",
    clip(NEW, "1 The First Spark… and Why It Failed", 50, 4),
    clip(NEW, "An engine is a small controlled accident.", 60, 5),
    clip(NEW, "2 Learning From Noise", 300, 22),
    clip(NEW, "Listen before you take it apart.", 310, 23),
]
FILE = save("My Clippings.txt", "\ufeff" + "==========\r\n".join(clips) + "==========\r\n")
library = [
    book(
        "book-river",
        "The patient river",
        "Elena Marsh",
        [
            {"id": "r1", "k": "note", "text": "My own note, with no chapter", "ts": 5},
        ],
    ),
    book("book-garden", "A garden for yourself", "oren pike"),
    book("book-other", "Other Gardens", "Oren Pike"),
    book("book-star", "El mapa de las estrellas", "Lucia Campo"),
    book("book-rest", "The Patient River", "Another Writer"),
]
LIBRARY = save("library.json", json.dumps({"app": "book-notes", "version": 1, "records": library}))
HTML = save(
    "notebook.html",
    """<html><body><div class="bookTitle">El mapa de las estrellas</div><div class="authors">Campo, Lucía</div>
<div class="sectionHeading">Capítulo 1 La noche</div>
<div class="noteHeading">Highlight (<span class="highlight_yellow">yellow</span>) - Page 13 · Location 190</div><div class="noteText">Las estrellas no se mueven, nos movemos nosotros.</div>
<div class="sectionHeading">Capítulo 2 El amanecer</div>
<div class="noteHeading">Highlight (<span class="highlight_blue">blue</span>) - Page 40 · Location 600</div><div class="noteText">Amanecer es una forma de girar.</div>
<div class="noteHeading">Note - Page 40 · Location 601</div><div class="noteText">Buscar más sobre esto</div></body></html>""",
)
BOOKS = """new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{q.result.transaction('recs')
.objectStore('recs').getAll().onsuccess=e=>ok(Object.fromEntries(e.target.result.map(w=>w.rec)
.filter(r=>r.type==='book'&&!r.deleted).map(r=>[r.title,r])))}})"""

try:
    with sync_playwright() as p:
        page = p.chromium.launch().new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL)
        page.set_input_files("#imp", LIBRARY)
        page.wait_for_selector("#map svg")

        def load(path, where="#kfile"):
            page.goto(URL + "#map")
            page.goto(URL + "#kindle")
            page.wait_for_selector(where, state="attached")
            page.set_input_files(where, path)
            page.wait_for_selector(".krow", state="attached")

        def live(title):
            """chapter name -> texts, as stored"""
            r = page.evaluate(BOOKS)[title]
            items = [i for i in r["items"] if not i.get("del")]
            names = {i["id"]: i["title"] for i in items if i["k"] == "chapter"}
            out = {n: [] for n in names.values()}
            for i in sorted(items, key=lambda i: i.get("loc", 0)):
                if i["k"] != "chapter":
                    out.setdefault(names.get(i.get("chap"), "-"), []).append(i["text"])
            return out

        section("Which book")
        load(FILE)
        rows = {
            k: page.locator(f'.krow:has-text("{k}")')
            for k in ["Patient River", "A Garden", "estrellas", "Small"]
        }
        ok(rows["Patient River"].locator("select").input_value() == "book-river", "same title and author")
        ok(rows["estrellas"].locator("select").input_value() == "book-star", "Spanish file, accents ignored")
        ok(rows["Small"].locator("select").input_value() == "new", "unknown title is a new book")
        ok(rows["A Garden"].locator("select").input_value() == "", "a similar title waits for an answer")
        ok("left out" in page.inner_text(".kbar"), "and is left out until then")
        before = page.evaluate(BOOKS)
        ok(len(before) == 4 or len(before) == 5, "nothing is saved before importing")
        page.screenshot(path=SHOTS + "k1.png", full_page=True)
        rows["A Garden"].locator("select").select_option("book-garden")
        page.wait_for_function("!document.querySelector('.kbar small')")
        page.click("[data-act=kimport]")
        page.wait_for_selector("[data-act=kundo]")

        section("Which chapter")
        page.evaluate("1")
        recs = page.evaluate(
            "new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{q.result.transaction('recs')"
            ".objectStore('recs').get('book-river').onsuccess=e=>ok(e.target.result.rec)}})"
        )
        names = {i["id"]: i["title"] for i in recs["items"] if i["k"] == "chapter"}
        where = {i["text"]: names.get(i.get("chap"), "-") for i in recs["items"] if i["k"] != "chapter"}
        ok(where[LONG] == "Chapter 1 · WHERE WATER BEGINS", "after the heading of chapter 1")
        ok("Water always looks for the lowest place" not in where, "the longer of two versions is kept")
        ok(where["A bend is a river changing its mind slowly."] == "Chapter 2 · THE BEND", "chapter 2")
        ok(
            where["2. Look at both banks before you cross"] == "Chapter 2 · THE BEND",
            "a list is not a chapter",
        )
        ok(
            where["Chapter 2 explains why floods are useful, I think."] == "Chapter 2 · THE BEND",
            "a sentence about a chapter is not a heading",
        )
        ok(
            where["A line before any chapter was highlighted in this book."] == "Before Chapter 1",
            "what comes before the first heading stays before it",
        )
        ok(where["My own thought about bends"] == "Chapter 2 · THE BEND", "Kindle notes come too")
        ok(not any("garden" in t.lower() or "Weeding" in t for t in where), "no highlight from another book")
        page.goto(URL + "#book/book-river/notes")
        page.wait_for_selector(".chapter")
        shown = page.locator(".chapter h2").all_inner_texts()
        ok(
            shown
            == ["Chapter 1", "Before Chapter 1", "Chapter 1 · WHERE WATER BEGINS", "Chapter 2 · THE BEND"],
            f"own notes apart, then the order of the book: {shown}",
        )
        page.screenshot(path=SHOTS + "k2.png", full_page=True)
        small = live("Small Engines")
        ok(
            small
            == {
                "Chapter 1 · The First Spark… and Why It Failed": [
                    "An engine is a small controlled accident."
                ],
                "Chapter 2 · Learning From Noise": ["Listen before you take it apart."],
            },
            f"numbered headings in the new book {list(small)}",
        )
        ok(page.evaluate(BOOKS)["Small Engines"]["author"] == "Ada Bloom", "title and author are cleaned")

        section("Again, and what is new since then")
        load(FILE)
        ok("Nothing new" in page.inner_text("[data-act=kimport]"), "importing twice adds nothing")
        ok(
            page.locator('.krow:has-text("A Garden") select').input_value() == "book-garden",
            "the choice is remembered",
        )
        page.goto(URL + "#book/book-river/notes")
        helpers.open_chapters(page)
        page.click('.item:has-text("lowest place") .more')
        page.click(".editing .d")
        page.wait_for_selector("text=Deleted.")
        extra = open(FILE, encoding="utf-8", newline="").read() + clip(
            RIVER, "Late highlight in the first chapter.", 200, 15
        )
        load(save("My Clippings.txt", extra + "==========\r\n"))
        ok(
            "Import 1 into 1 book" in page.inner_text("[data-act=kimport]"),
            "only the new one, not the deleted one",
        )
        page.click("[data-act=kimport]")
        page.wait_for_selector("[data-act=kundo]")
        r = page.evaluate(
            "new Promise(ok=>{const q=indexedDB.open('booknotes',1);q.onsuccess=()=>{q.result.transaction('recs')"
            ".objectStore('recs').get('book-river').onsuccess=e=>ok(e.target.result.rec)}})"
        )
        names = {i["id"]: i["title"] for i in r["items"] if i["k"] == "chapter"}
        late = next(i for i in r["items"] if i["text"].startswith("Late"))
        ok(names[late["chap"]] == "Chapter 1 · WHERE WATER BEGINS", "filed in the middle, where it belongs")

        section("Undo")
        page.click("[data-act=kundo]")
        page.wait_for_selector("text=Import undone.")
        page.goto(URL + "#book/book-river/notes")
        page.wait_for_selector(".chapter")
        ok("Late highlight" not in page.inner_text("#tab"), "undone")
        load(save("My Clippings.txt", extra + "==========\r\n"))
        page.click("[data-act=kimport]")
        page.wait_for_selector("[data-act=kundo]")
        page.goto(URL + "#book/book-river/notes")
        page.wait_for_selector(".chapter")
        ok(page.locator('.item:has-text("Late highlight")').count() == 1, "and can be imported again")

        section("Notebook exported by the Kindle app")
        load(HTML, "#kapp")
        ok(
            "2 new" in page.inner_text(".krow") and "1 already" in page.inner_text(".krow"),
            "only what is missing",
        )
        page.click("[data-act=kimport]")
        page.wait_for_selector("[data-act=kundo]")
        star = live("El mapa de las estrellas")
        ok(
            star.get("Capítulo 1 · La noche") == ["Las estrellas no se mueven, nos movemos nosotros."]
            and star.get("Capítulo 2 El amanecer")
            == ["Amanecer es una forma de girar.", "Buscar más sobre esto"],
            f"chapters from the export {list(star)}",
        )

        section("Wrong file")
        page.goto(URL + "#map")
        page.goto(URL + "#kindle")
        page.set_input_files("#kfile", save("x.txt", "just some text"))
        page.wait_for_selector("text=No Kindle highlights found")
        ok(True, "a clear message")
        ok(not errors, f"no page errors {errors[:3]}")
finally:
    server.kill()
finish()
