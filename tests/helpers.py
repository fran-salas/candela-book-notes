"""Shared by all tests. Run them from the repository root, after `npm run build`."""

import os
import subprocess
import sys
import tempfile
import time

LIBRARY = "tests/fixtures/library.json"
SHOTS = "tests/shots/"
os.makedirs(SHOTS, exist_ok=True)
passed, failed = [], []


def ok(condition, message):
    print("  ok  " if condition else "  FAIL", message)
    (passed if condition else failed).append(message)


def section(title):
    print("\n" + title)


def serve(folder, port):
    """Static web server, like GitHub Pages."""
    command = [sys.executable, "-m", "http.server", str(port), "-d", folder]
    server = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    return server


def open_chapters(page):
    """Chapters start closed: opens them all."""
    page.wait_for_selector(".chapter")
    while page.locator(".chapter:not(.open) .chead").count():
        page.locator(".chapter:not(.open) .chead").first.click()


def tmp(name):
    return os.path.join(tempfile.mkdtemp(), name)


def finish():
    print(f"\n{len(passed)} passed, {len(failed)} failed", failed or "")
    sys.exit(1 if failed else 0)
