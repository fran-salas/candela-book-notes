<div align="center">

<img src="icons/icon-192.png" width="88" alt="Candela app icon">

# Candela

[![Tests](https://github.com/fran-salas/candela-book-notes/actions/workflows/test.yml/badge.svg)](https://github.com/fran-salas/candela-book-notes/actions/workflows/test.yml)
![Licence: MIT](https://img.shields.io/badge/licence-MIT-1f6b57)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/definition-dark.png">
  <img src="docs/images/definition-light.png" width="760" alt="candela, noun: base unit of how bright a light source appears to the human eye.">
</picture>

A free book notes app for your phone and PC.<br>
Import your Kindle highlights, draw mind maps, write summaries, and see how your books connect through a beautiful graph.<br>
It's private, syncs between your devices for free and has an offline mode.

[Try the demo](https://fran-salas.github.io/candela-book-notes/?demo) · [Open the app](https://fran-salas.github.io/candela-book-notes/) · [Get your own copy](#get-your-own-copy)

<img src="docs/images/hero.png" alt="The map on a PC and the notes of a book on a phone">

</div>

## What's new in 1.5

- Chapters are sorted by number. Chapter 1 goes before Chapter 2 even if you add it later.
- A book is now To read, Reading or Read. Books with an older status are changed for you, and your tracks keep their progress.
- Dark Mode is on by default. You can turn it off in Options.

## Contents

- [User manual](#user-manual)
- [Import from Kindle](#import-from-kindle)
- [Get your own copy](#get-your-own-copy)
- [Your data](#your-data)
- [For developers](#for-developers)

## User manual

The bar at the bottom has four buttons: Map, Search, Books and Options.

To look around first, open the [demo](https://fran-salas.github.io/candela-book-notes/?demo). It has 12 sample books and goes back to the start when you reload the page.

### Map and search

<img src="docs/images/map.png" alt="The map of themes, the books of one theme, and a search">

Each circle is a theme. Its number tells you how many books it has. A line joins two themes that share books, and a thicker line means more books in common.

1. Tap a theme to see its books and topics.
2. Tap a book or a topic to see what it is connected to. The details appear below the map, or beside it on a PC.
3. Use the arrows to see more books, or the buttons below the map to show one topic.

Tap **Search** to find a word in your titles, authors, notes and mind maps. You can leave out the accents.

### Books

<img src="docs/images/books.png" alt="The shelves, a reading track, and the pages read per year">

**Books** shows one shelf per theme. You can filter the shelves by status and change the order.

To add a book, tap **Add book**, write the title, choose its topics and tap **Add**. A book can have topics from several themes.

**Tracks** are reading lists with an order. They show what you have read and which book comes next. You can follow them in the app, but not create them there yet.

**Stats** shows the pages you read each year. It counts books that have a finish date and a number of pages.

### Inside a book

<img src="docs/images/book.png" alt="The summary of a book, its notes, and the page to edit its details">

A book has two tabs.

**Summary** has the mind map and three boxes: Claims, Verdict and What I'll do different. They save as you type. For the mind map you can start empty, use a template or start from your notes.

**Notes** has your notes and highlights by chapter. Tap a chapter to open or close it.

- To write a note, tap **Add note**, choose the chapter and tap **Save note**. You can also add a picture.
- To create a chapter, choose **+ New chapter** in the same list.
- To sum up a chapter, open it and tap **Add summary**.

**Connected books** lists books on the same topics. Tap **Link another book** to add one yourself and say how they are connected.

To change the title, status, rating, dates, pages or topics, tap **Edit** and then **Save**. To remove a date, tap **Clear** above it.

### Options

<img src="docs/images/light.png" alt="Options with Dark Mode off, the map and a book in the light version">

- **Dark Mode**: turn it off to use the light version. Each device keeps its own setting.
- **Themes and topics**: add, rename or delete them.
- **Kindle**: import your highlights.
- **Offline**: tells you if the app is ready to open without internet.
- **Sync iPhone and PC**: connect your devices. See [Sync your devices](#3-sync-your-devices).
- **Backup**: save everything in one file, or load a file you saved before.

## Import from Kindle

<img src="docs/images/kindle.png" alt="Choosing the Kindle file and checking the books before importing">

1. Connect the Kindle to a computer with its cable.
2. In Candela, open **Options › Import from Kindle**.
3. Choose the file `My Clippings.txt`. It is in the `documents` folder of the Kindle.
4. Check where each book goes, and change it if it is wrong.
5. Tap **Import**. You can undo it right after.

You can import the same file again later. Only new highlights are added, and the ones you deleted do not come back. Chrome and Edge remember the file, so next time you only need to tap **Check my Kindle**.

Highlight the chapter titles while you read. Candela uses them to put the highlights that follow in the right chapter. If a book has no highlighted titles, all its highlights go to a chapter called "Kindle highlights".

If you have no cable, export the notebook of a book from the Kindle app and choose that file instead.

## Get your own copy

You can use the [app](https://fran-salas.github.io/candela-book-notes/) as it is. Your notes stay in your browser. Follow these steps if you prefer to have it at your own address. You need a free GitHub account.

### 1. Publish the app

1. Fork this repository.
2. In your fork, open **Settings › Pages**.
3. Choose **Deploy from a branch**, then **main** and **/ (root)**. Save.
4. Wait a few minutes. Your app is at `https://YOUR-NAME.github.io/candela-book-notes/`.

### 2. Install it

| Device | Steps |
| --- | --- |
| iPhone, iPad | Open the address in Safari. Tap **Share**, then **Add to Home Screen**. |
| Windows, Mac, Linux | Open it in Chrome or Edge. Click **Install** in the address bar. |
| Android | Open it in Chrome. Tap **⋮**, then **Add to Home screen**. |

Keep it open with internet until **Options › Offline** says it is ready.

### 3. Sync your devices

This step is optional. It works with any copy of the app, including this one.

1. Create a new repository on GitHub and make it **private**. Your notes are saved there.
2. Create an [access token](https://github.com/settings/personal-access-tokens/new) for that repository only. Under permissions, set **Contents** to **Read and write**.
3. In Candela, open **Options** and go to **Sync iPhone and PC**.
4. Write `your-name/your-private-repository`, paste the token in **Access key** and tap **Connect**.
5. Repeat steps 3 and 4 on your other devices.

The token expires on the date you choose. When that happens, create another one and connect again.

> [!IMPORTANT]
> Do not keep your notes in the public repository of the app. Candela does not sync with public repositories.

## Your data

- Your books and notes are saved in the browser of each device. There is no Candela account or server, and no tracking.
- If you do not use sync or save a backup, you lose your notes when you clear the browser data.
- With sync, your notes are also saved in your private repository, in one file per book.
- If you change the same note on two devices, the latest change is kept. Changes to different notes are all kept.
- The token stays in the browser where you typed it. It is not included in backups.
- Other sites under the same `YOUR-NAME.github.io` address can read the same browser storage. Only publish sites you trust there.

## For developers

You need Node 20 or later. The tests also need Python 3.

```bash
npm install
npm start
```

The app opens at `http://localhost:8080`.

To run the tests:

```bash
pip install -r tests/requirements.txt
playwright install chromium
npm test
```

The tests run in Chromium. Safari is not tested.

| Command | Use |
| --- | --- |
| `npm run build` | Builds the app in `dist/` |
| `npm run release` | Builds the app and copies it to the root, where GitHub Pages reads it |
| `npm run fixture` | Creates the sample library for the tests |
| `npm run screenshots` | Takes the pictures of this page |
| `npm run format` | Formats the code |

The source code is in `src/`:

| File | Content |
| --- | --- |
| `app.js` | Screens and actions |
| `graph.js` | The map |
| `draw.jsx` | Mind maps and templates |
| `kindle.js` | Kindle import |
| `store.js` | Local database |
| `sync.js` | Sync with GitHub |
| `text.js` | Search |
| `topics.js` | Themes and topics for new users |
| `demo.js` | The demo |
| `sw.js` | Offline use and updates |
| `style.css` | Styles |

Do not edit the app files in the root. Change `src/` and run `npm run release`.

## Credits

Made by [Fran Salas](https://github.com/fran-salas).

Mind maps use [Excalidraw](https://github.com/excalidraw/excalidraw). The definition uses the font [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant). See [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt) for all licences.

## Licence

[MIT](LICENSE)
