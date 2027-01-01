"""Renders the app icon to PNG in the sizes iOS, Android and Windows ask for."""

from playwright.sync_api import sync_playwright

svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%"><rect width="100" height="100" fill="#24594b"/><g stroke="#f7f5f0" stroke-width="3" fill="none"><path d="M50 50L50 24M50 50L74 58M50 50L30 70M50 50L27 40M50 50L68 32"/></g><circle cx="50" cy="50" r="11" fill="#f7f5f0"/><circle cx="50" cy="24" r="7" fill="#f2c14e"/><circle cx="74" cy="58" r="8" fill="#f08a5d"/><circle cx="30" cy="70" r="8" fill="#8fd0bb"/><circle cx="27" cy="40" r="6" fill="#c9a7eb"/><circle cx="68" cy="32" r="5" fill="#9cc9f5"/></svg>'
with sync_playwright() as p:
    b = p.chromium.launch()
    for s in (180, 192, 512):
        g = b.new_page(viewport={"width": s, "height": s})
        g.set_content('<body style="margin:0;height:100vh">' + svg)
        g.screenshot(path=f"icons/icon-{s}.png")
