# Candela

Candela is a book notes app for people who want to remember what they read. It works offline and keeps your notes on your own devices.

**[Try the demo](https://fran-salas.github.io/fran-salas-candela-booknotes/?demo)**: 12 classic books with sample notes. Nothing to install, no account.

[![Tests](https://github.com/fran-salas/fran-salas-candela-booknotes/actions/workflows/test.yml/badge.svg)](https://github.com/fran-salas/fran-salas-candela-booknotes/actions/workflows/test.yml)

![Map of themes, with lines between themes that share books](docs/map.png)

## What it does

- **Map:** your library as themes, with lines between the ones that share books
- **Notes by chapter:** your own words and photos, with a summary for each chapter
- **Reflect:** a mind map, the whole book in one sentence, and what you will do differently
- **Connected books:** link two books and say why. Books on the same topic are suggested
- **Tracks:** reading lists in order, with your progress
- **Stats:** pages read per year
- **Search:** any word in any note, with or without accents

![A book page with chapter notes and connected books](docs/book.png)

## Use it

1. Open [Candela](https://fran-salas.github.io/fran-salas-candela-booknotes/).
2. Install it if you like: **Install app** in Chrome or Edge, or **Share > Add to Home Screen** on an iPhone.
3. Add your first book.

To host your own copy, fork this repository and turn on GitHub Pages for the `main` branch. There is nothing to build.

## Your data

Your notes are stored in your browser, and this site has no server or tracking. You can save everything to one backup file from **Options**.

To use several devices, Candela can sync through a **private** GitHub repository of yours:

1. Create an empty private repository, and add a README to it.
2. Create a [fine-grained token](https://github.com/settings/personal-access-tokens) for that repository only, with **Contents: Read and write**.
3. Enter both in **Options** on each device.

The token is saved in that browser, so only do this on devices you trust. Candela refuses to sync to a public repository.

## Limits

- This repository holds the built app. The readable source code is not here yet.
- Themes and topics can be edited, but the interface is in English only.
- If you never turn on sync or save a backup, clearing your browser data deletes your notes.

## Test it

```bash
pip install playwright && playwright install chromium
python tests/smoke.py
```

The test opens the app in a real browser. It checks adding a book, the demo, and offline use, and that the demo never touches your own library.

## Credits

Made by [Fran Salas](https://github.com/fran-salas) with help from Claude. Mind maps use [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT). Released under the [MIT license](LICENSE).
