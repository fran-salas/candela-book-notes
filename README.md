<div align="center">

<img src="icons/icon-192.png" width="88" alt="Candela app icon">

# Candela

[![Tests](https://github.com/fran-salas/candela-book-notes/actions/workflows/test.yml/badge.svg)](https://github.com/fran-salas/candela-book-notes/actions/workflows/test.yml)
![Licence: MIT](https://img.shields.io/badge/licence-MIT-1f6b57)
![Imports Kindle highlights](https://img.shields.io/badge/imports-Kindle_highlights-1f6b57)
![Works offline](https://img.shields.io/badge/works-offline-1f6b57)
![Installs on iPhone, Android and PC](https://img.shields.io/badge/installs_on-iPhone_·_Android_·_PC-1f6b57)
![No tracking](https://img.shields.io/badge/tracking-none-1f6b57)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/definition-dark.png">
  <img src="docs/images/definition-light.png" width="760" alt="candela, noun: base unit of how bright a light source appears to the human eye.">
</picture>

<br>

**Your book notes on one map.**

A free book notes app for your phone and PC.<br>
Import your Kindle highlights, draw mind maps, write summaries, and see how your books connect through a beautiful graph.<br>
It´s private and syncs between your devices for free and has offline mode.

[**Try the demo**](https://fran-salas.github.io/candela-book-notes/?demo) · [Open the app](https://fran-salas.github.io/candela-book-notes/) · [Get your own copy](#get-your-own-copy)

<img src="docs/images/hero.png" alt="Candela on a PC, showing the map of themes, and on a phone, showing the notes of a book">

</div>

## What's new in 1.5

- **Chapters in order.** Chapter 1 always comes before Chapter 2, whenever you add it.
- **Three statuses.** To read, Reading and Read. Older ones are converted for you, and tracks keep their progress.
- **Dark Mode.** On by default. Turn it off in Options.

## Why

Notes about books tend to get lost: in a highlights file, in a long document, in an app that needs a connection.
Candela keeps them together and shows **how your books connect**. One book can belong to several themes, so the links appear by themselves.

## What it does

<img src="docs/images/map-theme.png" alt="The map of themes, the History theme with its topics and books, and the bookshelves">

- **A map, not a list.** Themes sit on a circle. The bigger the circle, the more books. The thicker the line, the more books two themes share.
- **Shelves.** One shelf per theme, with filters by status.
- **Notes by chapter.** Chapters open with a tap. Write in your own words, add pictures and a short summary of each chapter.
- **Search any word** in every note, title and mind map. Accents don't matter.

<img src="docs/images/kindle.png" alt="Checking a Kindle import, the notes of a book by chapter, and writing a new note">

- **Kindle import.** Choose `My Clippings.txt` and every highlight goes to its own book and chapter. [See how](#import-from-kindle).

<img src="docs/images/reflect.png" alt="A mind map and reflection, a reading track with branches, and pages read per year">

- **Mind maps.** [Excalidraw](https://excalidraw.com) is built in. Start empty, from a template, or from your notes.
- **Connected books.** Link two books and say why. Books on the same topics are suggested.
- **Summary first.** A book opens on its summary: the mind map, its claims, your verdict, and what you will do differently.
- **Tracks.** Follow a reading path with branches, and see what comes next.
- **Stats.** Pages read per year.

<img src="docs/images/dark.png" alt="The map, the shelves and a book in dark mode">

- **Dark mode** follows your device.
- **Offline first.** Everything opens, saves and searches without a connection.

## Try it

**[Open the demo](https://fran-salas.github.io/candela-book-notes/?demo)**: 12 classic books with sample notes. There is nothing to install and no account. Try anything, because it resets when you reload, and it never touches your own library.

Ready to start? [Open the app](https://fran-salas.github.io/candela-book-notes/) and add your first book. Your notes stay in your browser. If you want your own address and sync between devices, read on.

## Import from Kindle

Your Kindle keeps the highlights of all your books mixed together in one file. Candela sorts them out.

1. Connect the Kindle to a computer with its cable.
2. In Candela, open **Options › Import from Kindle** and choose `My Clippings.txt`, in the `documents` folder of the Kindle.
3. Check the list and import. Nothing is saved before that, and you can undo it.

- **The right book.** It compares title and author, and ignores subtitles, editions, accents and "Surname, Name". If it is not sure, it asks you, and remembers your answer.
- **The right chapter.** If you highlight chapter titles while you read, the highlights that follow go under them.
- **No duplicates.** Import the same file as often as you like. Only what is new is added, and what you deleted stays deleted.
- **One click next time.** Chrome and Edge on a computer remember the file, so you only press **Check my Kindle**.

No cable? Export the notebook of a book from the Kindle app and choose that file. It brings the real chapter names.

> Amazon has no way for other apps to read your highlights directly, so Candela works with the files you already have. They are read on your device. If you use sync, the imported notes go to your private repository like any other note.

## Get your own copy

You need a free GitHub account. It takes about 15 minutes, once.

### 1. Publish the app

1. **Fork** this repository.
2. In your fork, open **Settings › Pages**. Choose **Deploy from a branch**, then **main** and **/ (root)**, and save.
3. After a few minutes your app is at `https://YOUR-NAME.github.io/candela-book-notes/`.

### 2. Install it

| Device | How |
| --- | --- |
| **iPhone, iPad** | Open the address in Safari, then **Share › Add to Home Screen** |
| **Windows, Mac, Linux** | Open it in Chrome or Edge and click **Install** in the address bar |
| **Android** | Open it in Chrome, then **⋮ › Add to Home screen** |

Open it once while online and wait until **Options › Offline** says it is ready.

### 3. Sync your devices (optional)

1. Create a second repository. It must be **private**. Your notes will live there.
2. Create a [fine-grained access token](https://github.com/settings/personal-access-tokens/new) for **only that repository**, with **Contents: Read and write**.
3. On each device, open **Options › Sync**, type `your-name/your-private-repository` and paste the token.

> [!IMPORTANT]
> Keep your notes in a private repository, never in the public one that serves the app. Candela refuses to sync with a public repository.

## How it works

```mermaid
flowchart LR
  subgraph Phone
    A[Candela] <--> B[(IndexedDB)]
  end
  subgraph PC
    C[Candela] <--> D[(IndexedDB)]
  end
  P[Public repository<br>the app, no notes] -- GitHub Pages --> A & C
  B <-. when online .-> R[(Your private repository<br>one small file per book)]
  D <-. when online .-> R
```

- **Local first.** Each device keeps a full copy in its own browser storage. The screen never waits for the network.
- **Fine-grained merging.** Every field and every note has its own timestamp. If you edit the same book on two offline devices, both changes survive. If you edit the same note on both, the newest one wins.
- **Plain files.** Notes are stored as readable JSON, so you can always take them elsewhere.
- **Small.** About 4 MB for the whole app, most of it the drawing tool. The interface is plain JavaScript; React is there only for Excalidraw.

### Privacy

- There is no account, no analytics and no Candela server.
- The sync token is kept in the browser of each device. It is never written to backups or to your repository.
- Browser storage belongs to a web address. Other sites you publish under the same `YOUR-NAME.github.io` share it, so only publish code there that you trust.

## Development

You need Node 20 or later, and Python 3 for the tests.

```bash
npm install
npm start                # builds and serves http://localhost:8080
```

```bash
pip install -r tests/requirements.txt
playwright install chromium
npm test                 # 116 checks in a real browser
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the app into `dist/` |
| `npm run release` | Builds and updates the site files in the root, ready to commit |
| `npm run fixture` | Regenerates the library the tests use |
| `npm run screenshots` | Retakes the pictures in this page |
| `npm run format` | Formats the code |

The tests simulate a PC and a phone with a fake GitHub. They cover editing on both while offline, merging, updating from an older version, deleting and undoing, importing from Kindle, and searching 230 books. They run in Chromium; Safari is not covered automatically. `python tests/smoke.py` checks the published files in the root.

### Project structure

```text
src/
  app.js       screens, routes and actions
  store.js     local database and merging
  sync.js      sync through a private GitHub repository
  kindle.js    reads Kindle files and finds the book and chapter
  graph.js     the map
  draw.jsx     mind maps and templates (Excalidraw)
  demo.js      the demo behind ?demo, with its own separate library
  topics.js    the themes and topics you start with
  text.js      accent-free search
  sw.js        offline copy and updates
  style.css    the design
tests/         browser tests
scripts/       build, release, test data and screenshots
docs/images/   pictures for this page
```

The other files in the root (`index.html`, `app.js`, `demo.js`, `demo-library.json`, `style.css`, `draw.css`, `sw.js`, `manifest.webmanifest`, the icons, `c/` and `fonts/`) are **generated**. GitHub Pages serves them. Don't edit them by hand: change `src/` and run `npm run release`.

### Make it yours

Change the themes and topics inside the app, in **Options › Edit themes**. To change what new users start with, edit `src/topics.js`. Colours and spacing are at the top of `src/style.css`.

## Known limits

- If you never turn on sync or save a backup, clearing your browser data deletes your notes.
- Sync needs a GitHub account and a token. The token has an expiry date, so you will need to renew it.
- Kindle import reads the `My Clippings.txt` file and the notebook exported by the Kindle app. Books whose chapter titles you never highlighted get one chapter called "Kindle highlights".
- There is no sharing between people. Candela is for one reader on several devices.
- The interface is in English. Notes can be in any language.

## Credits

Made by [Fran Salas](https://github.com/fran-salas) with help from Claude.

- The definition is set in [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) (SIL Open Font License).
- Mind maps by [Excalidraw](https://github.com/excalidraw/excalidraw).
- Bundled by [esbuild](https://esbuild.github.io), tested with [Playwright](https://playwright.dev).
- Licences of everything included: [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Licence

[MIT](LICENSE) © Fran Salas
