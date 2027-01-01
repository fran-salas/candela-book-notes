"""Opens Candela in a real browser and checks the demo, a new library, and offline use.

    pip install playwright && playwright install chromium
    python tests/smoke.py
"""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = os.environ.get("SHOTS")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}/"


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(600)
        page.screenshot(path=f"{SHOTS}/{name}.png")


with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("CHANNEL") or None)
    context = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    # A new visitor starts with an empty library.
    page.goto(URL)
    expect(page.get_by_text("Add my first book")).to_be_visible()

    # They add a book and a note.
    page.goto(URL + "#add")
    page.locator('input[name="title"]').fill("My own book")
    page.locator("form button.pri").last.click()
    expect(page.locator("h1.title")).to_have_text("My own book")
    page.get_by_role("tab", name="Notes").click()
    page.locator("#addnote").click()
    page.locator("#ctext").fill("My first note")
    page.locator("#csave").click()
    expect(page.get_by_text("My first note")).to_be_visible()

    # The demo has its own library, and never shows or changes theirs.
    page.goto(URL + "?demo#map")
    expect(page.locator("#demobar")).to_be_visible()
    shot(page, "map")
    page.goto(URL + "?demo#books")
    expect(page.locator('a.cover[href="#book/demo-quixote"]').first).to_be_visible()
    expect(page.get_by_text("My own book")).to_have_count(0)
    shot(page, "shelves")
    page.goto(URL + "?demo#book/demo-meditations/notes")
    page.locator(".chead").first.click()
    expect(page.get_by_text("He is writing to himself")).to_be_visible()
    shot(page, "book")
    page.goto(URL + "?demo#track/demo-track-live")
    expect(page.get_by_text("3 of 3 read")).to_be_visible()
    page.goto(URL + "?demo#stats")
    expect(page.get_by_text("Finished in 2026")).to_be_visible()
    shot(page, "stats")
    page.goto(URL + "?demo#options")
    expect(page.locator("#sf")).to_be_hidden()

    # Back in the real app, only their book is there.
    page.goto(URL + "#books")
    expect(page.get_by_text("My own book").first).to_be_visible()
    expect(page.locator('a[href*="demo-"]')).to_have_count(0)

    # Both open without internet once the offline copy is ready.
    page.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    page.reload()
    context.set_offline(True)
    page.goto(URL + "#books")
    expect(page.get_by_text("My own book").first).to_be_visible()
    page.goto(URL + "?demo#books")
    expect(page.locator('a.cover[href="#book/demo-quixote"]').first).to_be_visible()

    assert not errors, errors
    browser.close()
print("All checks passed")
