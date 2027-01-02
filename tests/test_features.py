"""Updating the app, notes and chapters, editing, and drawing templates, on a phone-sized screen."""

import os
import re, shutil
import helpers
from helpers import ok, section, finish, LIBRARY, SHOTS
from playwright.sync_api import sync_playwright

SITE = helpers.tmp("site")


def publish(version=None):
    shutil.rmtree(SITE, ignore_errors=True)
    shutil.copytree("dist", SITE)
    if version:
        p = SITE + "/sw.js"
        t = open(p).read()
        open(p, "w").write(re.sub("1\\.\\d-[0-9a-f]{6}", version, t, count=1))
        # the test server compares dates, so the old version must look older
        os.utime(p, (0, 0))


publish("0.9-old")
srv = helpers.serve(SITE, 8125)
U = "http://localhost:8125/"
try:
    with sync_playwright() as p:
        br = p.chromium.launch()
        c = br.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True
        )
        g = c.new_page()
        errs = []
        g.on("pageerror", lambda e: errs.append(str(e)))
        section("update from an older version: data and a renamed topic")
        g.goto(U)
        g.set_input_files("#imp", LIBRARY)
        g.wait_for_selector("#map svg")
        g.goto(U + "#topics")
        g.fill("[data-name=habits]", "My habits")
        g.press("[data-name=habits]", "Tab")
        g.goto(U + "#book/book-atomic/notes")
        g.click("#addnote")
        g.fill("#ctext", "old note kept")
        g.click("#csave")
        g.wait_for_selector("text=old note kept")
        g.goto(U + "#options")
        g.wait_for_function("document.querySelector('#off')?.textContent.startsWith('Ready')", timeout=30000)
        section("publish the new version over it")
        publish()
        g.reload()
        g.wait_for_selector("#update:not([hidden])", timeout=40000)
        ok(True, "update offered")
        g.click("#update")
        g.wait_for_timeout(3500)
        g.goto(U + "#topics")
        g.wait_for_selector("[data-name]")
        names = g.eval_on_selector_all("[data-name]", "e=>e.map(x=>x.value)")
        for n in [
            "Biographies",
            "Personal Finance",
            "Memoirs",
            "Literature",
            "Politics & Society",
            "My habits",
        ]:
            ok(n in names, "after update: " + n)
        ok("Lives" not in names and "Survivors" not in names, "old names gone")
        g.goto(U + "#book/book-atomic/notes")
        g.wait_for_selector(".chapter")
        ok(not g.locator(".item").first.is_visible(), "chapters start closed")
        helpers.open_chapters(g)
        ok("old note kept" in g.locator(".chapter").first.inner_text(), "old note is in chapter 1")
        ok(g.locator(".tabs a").count() == 2, "2 tabs")
        ok(g.locator("nav a").count() == 3 and g.locator("nav button").count() == 1, "map, search, books, options")
        g.screenshot(path=SHOTS + "n1.png")
        g.click("#addnote")
        g.select_option("#cchap", index=1)
        g.fill("#ctext", "note in two")
        g.click("#csave")
        g.wait_for_selector("text=note in two")
        ok("note in two" in g.locator(".chapter").nth(1).inner_text(), "note goes to chapter 2")
        g.locator(".item", has_text="note in two").locator(".more").click()
        g.select_option(".ec", index=2)
        g.click(".item .s")
        g.wait_for_timeout(500)
        ok("note in two" in g.locator(".chapter").nth(2).inner_text(), "note moved to chapter 3")
        g.locator(".chapter").nth(2).locator("[data-act=editchapter]").click()
        g.click(".cedit .d")
        g.wait_for_timeout(500)
        ok("note in two" in g.locator(".chapter").first.inner_text(), "deleted chapter: note back in 1")
        section("book with no chapters")
        g.goto(U + "#books")
        g.click("text=Add book")
        g.fill("[name=title]", "Fresh book")
        g.click("button[form=f]")
        g.wait_for_selector("#draw")
        ok(g.locator(".tabs a[aria-selected=true]").inner_text() == "Summary", "a book opens on its summary")
        g.click('.tabs a:has-text("Notes")')
        g.wait_for_selector(".chapter")
        ok(not g.locator("#composer").is_visible(), "the note form is hidden at first")
        ok("Chapter 1" in g.inner_text(".chapter"), "virtual chapter 1")
        g.click("#addnote")
        g.fill("#ctext", "first")
        g.click("#csave")
        g.wait_for_selector(".item")
        g.click("#addnote")
        g.select_option("#cchap", "+")
        g.fill("#ctitle", "Second part")
        g.fill("#ctext", "second")
        g.click("#csave")
        g.wait_for_selector('h2:has-text("Chapter 2 · Second part")')
        helpers.open_chapters(g)
        ok(
            "first" in g.locator(".chapter").nth(0).inner_text()
            and "second" in g.locator(".chapter").nth(1).inner_text(),
            "first note stays in 1",
        )
        section("templates")
        fid = g.url.split("#book/")[1].split("/")[0]
        g.goto(U + f"#book/{fid}/draw")
        g.click("text=One-page summary")
        g.wait_for_selector(".excalidraw canvas")
        g.wait_for_timeout(1500)
        g.screenshot(path=SHOTS + "n2.png")
        g.click("#done")
        g.wait_for_selector(".preview svg")
        ok(True, "built-in template")
        g.click("text=Save as my template")
        g.fill("#tplname input", "Mine")
        g.click("#tplname button")
        g.wait_for_timeout(500)
        g.goto(U + "#book/book-tennis/draw")
        g.wait_for_selector(".preview svg")
        g.goto(U + "#add")
        g.fill("[name=title]", "Another")
        g.click("button[form=f]")
        g.wait_for_selector(".tabs")
        g.click('.tabs a:has-text("Summary")')
        g.click("[data-act=usemine]")
        g.wait_for_selector(".excalidraw canvas")
        g.wait_for_timeout(800)
        g.click("#done")
        g.wait_for_selector(".preview svg")
        ok(True, "own template reused")
        for k in ["pm", "es", "lives"]:
            g.goto(U + "#theme/" + k)
            g.wait_for_selector("#map svg")
            g.screenshot(path=SHOTS + f"n-{k}.png")
        g.goto(U + "#map")
        g.wait_for_selector("#map svg")
        g.screenshot(path=SHOTS + "n3.png")
        g.goto(U + "#books")
        g.wait_for_selector(".cover")
        g.screenshot(path=SHOTS + "n4.png")
        ok(g.locator(".cover .stars").count() == 0, "covers: title and author only")
        g.goto(U + "#book/book-prometheus/notes")
        g.wait_for_selector(".meta")
        ok(not g.locator(".meta dl").is_visible(), "details hidden")
        g.screenshot(path=SHOTS + "n5.png")
        g.click(".meta summary")
        g.screenshot(path=SHOTS + "n6.png")
        ok(g.locator(".meta dl").is_visible(), "details open")
        g.click('.tabs a:has-text("Summary")')
        g.wait_for_selector(".preview svg")
        g.screenshot(path=SHOTS + "n7.png", full_page=True)
        ok(
            g.evaluate(
                "document.querySelector('#draw').getBoundingClientRect().top<document.querySelector('[data-f=big]').getBoundingClientRect().top"
            ),
            "mind map above the questions",
        )
        g.goto(U + "#books")
        g.wait_for_selector(".cover")
        g.goto(U + "#book/book-tennis/summary")
        g.wait_for_selector(".tabs")
        g.screenshot(path=SHOTS + "n8.png")
        g.click("header >> text=Edit")
        g.wait_for_selector("#f")
        g.screenshot(path=SHOTS + "n9.png")
        g.fill("[name=title]", "New title")
        g.fill("[name=author]", "New author")
        g.click("[data-k=phys]")
        g.click("[data-k=attn]")
        g.click("button[form=f]")
        g.wait_for_selector('h1:has-text("New title")')
        ok(
            "New author" in g.inner_text(".booktop") and g.url.endswith("/summary"),
            "edit from the book page, back on the same tab",
        )
        g.click(".meta summary")
        x = g.inner_text(".meta .chips")
        ok("Physics" in x and "Attention" not in x, "themes changed")
        g.click("text=Back")
        g.wait_for_selector(".cover")
        ok("New title" in g.inner_text(".shelves"), "back leads to books, new title shown")
        ok(not errs, f"no page errors {errs[:3]}")
finally:
    srv.kill()
finish()
