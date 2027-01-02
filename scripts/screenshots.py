"""Takes the README pictures from the test library and frames them."""

import base64
import sys

sys.path.insert(0, "tests")
import helpers
from playwright.sync_api import sync_playwright

OUT = "docs/images/"
URL = "http://localhost:8140/"
server = helpers.serve("dist", 8140)


def framed(shot, kind):
    data = "data:image/png;base64," + base64.b64encode(shot).decode()
    return f'<div class="{kind}"><img src="{data}"></div>'


STYLE = """<style>
*{box-sizing:border-box;margin:0}
body{font-family:-apple-system,"Segoe UI",Inter,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;gap:44px;height:100vh;overflow:hidden;background:BACK}
.phone{flex:none;width:300px;padding:9px;border-radius:50px;background:#111;box-shadow:0 0 0 1.5px #55585c,0 30px 60px rgba(10,30,24,.28)}
.phone img{display:block;width:100%;border-radius:41px}
.pc{flex:none;width:1000px;border-radius:14px;overflow:hidden;background:#e9e9ee;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 34px 70px rgba(10,30,24,.28);padding-top:30px;position:relative}
.pc::before{content:"";position:absolute;left:14px;top:10px;width:11px;height:11px;border-radius:50%;background:#c9c9cf;box-shadow:18px 0 #c9c9cf,36px 0 #c9c9cf}
.pc img{display:block;width:100%}
.over{margin-left:-170px;margin-top:150px;position:relative}
</style>"""
GREEN = "linear-gradient(150deg,#dcece5 0%,#eef1ee 55%,#f6efe0 100%)"
DARK = "linear-gradient(150deg,#0f2a22 0%,#14181a 60%,#2a2116 100%)"

with sync_playwright() as p:
    browser = p.chromium.launch()

    def device(width, height, scale, scheme="light"):
        page = browser.new_context(
            viewport={"width": width, "height": height}, device_scale_factor=scale, color_scheme=scheme
        ).new_page()
        if scheme == "light":
            page.add_init_script("localStorage.setItem('light', '1')")
        page.goto(URL)
        page.set_input_files("#imp", helpers.LIBRARY)
        page.wait_for_selector("#map svg")
        page.wait_for_timeout(4500)
        return page

    def shot(page, route, ready, action=None):
        page.goto(URL + "#" + route)
        page.wait_for_selector(ready)
        if action:
            action(page)
        page.wait_for_timeout(500)
        return page.screenshot()

    def compose(name, width, height, html, back=GREEN):
        page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1.5)
        page.set_content(STYLE.replace("BACK", back) + html)
        page.wait_for_timeout(300)
        page.screenshot(path=OUT + name + ".png")

    pc = device(1280, 800, 2)
    phone = device(390, 844, 2)
    night = device(390, 844, 2, "dark")

    def reading(g):
        # a chapter stays open between visits
        if not g.locator(".chapter.open").count():
            g.locator(".chead").first.click()

    compose(
        "hero",
        1400,
        860,
        framed(shot(pc, "map", "#map svg"), "pc")
        + framed(shot(phone, "book/book-voss/notes", ".chapter", reading), "phone over"),
    )
    compose(
        "map-theme",
        1100,
        720,
        framed(shot(phone, "map", "#map svg"), "phone")
        + framed(shot(phone, "theme/hist", "#map svg"), "phone")
        + framed(shot(phone, "books", ".cover"), "phone"),
    )
    compose(
        "reflect",
        1100,
        720,
        framed(shot(phone, "book/book-brain/summary", ".preview svg"), "phone")
        + framed(shot(phone, "track/track-mind", ".stops"), "phone")
        + framed(shot(phone, "stats", ".year"), "phone"),
    )
    # a clippings file with placeholder text: only titles and numbers are seen
    lines, at = [], 0
    for title, heads in {
        "How the World Really Works (Vaclav Smil)": ["1. Understanding Energy", "2. Understanding Food"],
        "Never Split the Difference: Tactics (Voss, Chris)": [
            "CHAPTER 1 THE NEW RULES",
            "CHAPTER 2 BE A MIRROR",
        ],
        "A Garden for You (Oren Pike)": [],
    }.items():
        for head in heads or [""]:
            for n in range(9 + 5 * len(lines) % 7):
                at += 40
                text = head if head and n == 0 else f"Placeholder highlight number {at}"
                lines.append(
                    f"{title}\n- Your Highlight at location {at}-{at + 2} | Added on Friday\n\n{text}\n"
                )
    path = helpers.tmp("My Clippings.txt")
    open(path, "w").write("==========\n".join(lines))

    def choose(g):
        g.set_input_files("#kfile", path)
        g.wait_for_selector(".krow")
        g.locator(".krow summary").first.click()

    def writing(g):
        g.click("#addnote")
        g.fill("#ctext", "People relax when they feel understood.")
        g.locator("#ctext").blur()

    compose(
        "kindle",
        1100,
        720,
        framed(shot(phone, "kindle", "#kact", choose), "phone")
        + framed(shot(phone, "book/book-voss/notes", ".chapter", reading), "phone")
        + framed(shot(phone, "book/book-prometheus/notes", ".chapter", writing), "phone"),
    )
    compose(
        "dark",
        1100,
        720,
        framed(shot(night, "map", "#map svg"), "phone")
        + framed(shot(night, "books", ".cover"), "phone")
        + framed(
            shot(
                night,
                "book/book-prometheus/notes",
                ".meta",
                lambda g: g.click(".meta summary"),
            ),
            "phone",
        ),
        DARK,
    )
server.kill()
