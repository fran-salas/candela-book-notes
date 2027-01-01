"""Draws the dictionary entry at the top of the README, for light and dark mode.

Needs the Cormorant Garamond font (SIL Open Font License):
    npm install --no-save @fontsource/cormorant-garamond
"""

import base64
import sys

from playwright.sync_api import sync_playwright

FONTS = (sys.argv[1:] or ["node_modules"])[
    0
] + "/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-"


def face(weight, style):
    data = base64.b64encode(open(f"{FONTS}{weight}-{style}.woff2", "rb").read()).decode()
    return f"@font-face{{font-family:C;font-weight:{weight};font-style:{style};src:url(data:font/woff2;base64,{data})}}"


PAGE = """<style>FACES
*{margin:0;box-sizing:border-box}
body{width:1000px;height:330px;background:transparent;font-family:C;color:INK}
.card{position:relative;width:1000px;height:330px;border-radius:28px;overflow:hidden;background:BACK;border:1px solid LINE;display:flex;align-items:center;padding-left:300px}
.glow{position:absolute;left:-130px;top:-165px;width:600px;height:600px;background:radial-gradient(circle,GLOW 0%,transparent 66%)}
svg{position:absolute;left:104px;top:38px}
.rule{position:absolute;left:262px;top:64px;bottom:64px;width:1px;background:RULE}
h1{font-size:74px;font-weight:600;line-height:1;letter-spacing:-.5px}
h1 i{font-style:normal;color:DOT;padding:0 3px;font-weight:400}
.say{font-size:25px;color:MUTE;margin:10px 0 20px;word-spacing:2px}
.say em{color:ACC}
p{font-size:33px;line-height:1.28;font-weight:500;width:620px}
</style><div class="card"><div class="glow"></div>
<svg width="96" height="254" viewBox="0 0 96 254"><defs><linearGradient id="w" x1="0" x2="1"><stop offset="0" stop-color="WAX1"/><stop offset=".45" stop-color="WAX2"/><stop offset="1" stop-color="WAX1"/></linearGradient>
<radialGradient id="f" cx=".5" cy=".72" r=".7"><stop offset="0" stop-color="#fffbe8"/><stop offset=".45" stop-color="#ffd35c"/><stop offset="1" stop-color="#f08a24"/></radialGradient></defs>
<path d="M48 4C60 30 70 44 70 62a22 22 0 0 1-44 0C26 44 40 32 48 4Z" fill="url(#f)"/>
<path d="M48 78v22" stroke="#4a3a2a" stroke-width="3" stroke-linecap="round"/>
<path d="M20 104c0-8 12-10 28-10s28 2 28 10v118H20Z" fill="url(#w)"/>
<path d="M62 100c7 2 8 30 4 44-2 8-9 6-9-2 0-16-2-38 5-42Z" fill="WAX2" opacity=".9"/>
<path d="M4 222h88c0 16-14 24-44 24S4 238 4 222Z" fill="ACC"/></svg>
<div class="rule"></div>
<div style="position:relative"><h1>can<i>·</i>de<i>·</i>la</h1><div class="say">/kænˈdɛlə/ &nbsp; <em>noun</em></div><p>Base unit of how bright a light source appears to the human eye.</p></div></div>"""
LOOKS = {
    "light": dict(
        INK="#26221c",
        BACK="linear-gradient(110deg,#fff6df,#fbfaf6 55%,#eef5f1)",
        LINE="#e9e2d0",
        GLOW="rgba(255,196,84,.55)",
        RULE="#d9cfb8",
        DOT="#d9953a",
        MUTE="#7b7263",
        ACC="#1f6b57",
        WAX1="#efe3c8",
        WAX2="#fffaf0",
    ),
    "dark": dict(
        INK="#f4ecdc",
        BACK="linear-gradient(110deg,#2b2112,#15171a 60%,#11211c)",
        LINE="#37332a",
        GLOW="rgba(255,176,58,.42)",
        RULE="#4a4334",
        DOT="#f0ad4e",
        MUTE="#b3a892",
        ACC="#3c9c80",
        WAX1="#c9b994",
        WAX2="#f6ecd2",
    ),
}
faces = "".join(face(*f) for f in [(400, "normal"), (400, "italic"), (500, "normal"), (600, "normal")])
with sync_playwright() as p:
    page = p.chromium.launch().new_page(viewport={"width": 1000, "height": 330}, device_scale_factor=2)
    for name, look in LOOKS.items():
        html = PAGE.replace("FACES", faces)
        for k, v in look.items():
            html = html.replace(k, v) if k not in ("LINE",) else html.replace("solid LINE", "solid " + v)
        page.set_content(html)
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(200)
        page.screenshot(path=f"docs/images/definition-{name}.png", omit_background=True)
