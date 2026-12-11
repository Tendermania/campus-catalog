# Campus Catalog

A self-hosted course platform for your own videos: sections → lessons (video + notes), homework with AI feedback, multiple courses.

## Windows .exe (no install)
`Campus Catalog.exe` is a single self-contained file: double-click it, your browser opens, keep the black window open while you use it (close it to quit). Your data is stored in `%APPDATA%\Campus Catalog\data` and can be moved any time in **Settings → Data & storage**.
Build it yourself: `node tools/build-exe.js` (see the header of that file for the one-time setup).

## Run it from source
Needs [Node.js](https://nodejs.org) 18+ (no `npm install` — there are no dependencies).

- **Windows:** double-click `start.bat`
- **Mac / Linux:** `./start.command` (or `node server.js`)

Then open http://localhost:47821. Change the port with `PORT=4000 node server.js`.

## Where things live
Everything is in the data folder (`data/` next to the server when run from source, `%APPDATA%\Campus Catalog\data` for the .exe; movable in Settings): `db.json` (courses, text, progress, settings) and `media/` (videos, thumbnails, covers).
Copy that folder to back up or move to another machine. Delete it to start from a blank slate.

## Quick tour
- **Edit mode** (switch in the left rail) reveals every editing control: add/rename/reorder/delete sections and lessons (drag cards, or use the ⋯ menus), edit lesson text, swap videos and thumbnails, edit homework.
- **Import videos** (course page, edit mode): drop videos + `.txt` notes, or a whole folder. Campus Catalog groups them into sections from folders or names like `Week 1 - Intro.mp4` / `1.2 Intro.mp4`, pairs each `.txt` with its video, and shows an editable preview before uploading. "Suggest with AI" can name sections/titles.
- **Downloads**: in edit mode, add a **Download / file** block to any lesson or assignment (zip, PDF, anything except web pages/scripts). Viewers get a download card.
- **Completion**: tick the circle on any lesson (cards, rows, the outline, or the bar under a lesson). Each course shows its own completion %.
- **Course style**: pick Circle, Skool or SOM per course (Course settings, or when importing). Styles are approximations of those platforms' layouts.
- **Moving things**: in edit mode, **Move lessons** (or a lesson's ⋯ → *Move to…*) lets you tick any lessons and send them to any section, at the start, the end or after a specific lesson. Hover between sections to **Add section here**, or use ⋯ → *Start a new section from here* to split a section in two.
- **Dragging sections**: grab a section header in edit mode. Every section folds up so the list is short, a "Drop here" slot appears between each one, and the page scrolls by itself when you hold the item near the top or bottom of the window.
- **Groups**: in edit mode, **Group sections** (or a section's ⋯ → *Put in a group…*) gathers several sections under one bigger collapsible heading, like all of Week 1. Groups show their own progress, can be renamed, moved or ungrouped from their ⋯ menu, and appear as headings in the lesson outline.
- **Renaming**: hover any lesson or section title and click the pencil. No edit mode needed.
- **Lesson editor**: the **Edit** button on a lesson opens a popup (title, section, video, notes, links, downloads). Close it and you're right back where you were.
- **Homework from your lessons**: Homework → *Generate with AI* writes assignments from your lesson titles and written notes (one per section, per lesson, or one overall), shows them for review, then adds the ones you keep. It can't see what's said in the videos, only what's written.
- **Editing homework**: in edit mode the answer box and AI feedback are hidden. Instead there's **Revise with AI**: describe a change (or tap a quick idea), review a colour-coded before/after preview, and only then Apply. A toast offers Undo afterwards.
- **Homework formatting**: every homework text box has a small toolbar (bold, italic, heading, bullets, numbers, quote). In edit mode, *Improve formatting* and the layout chips (bullets, headings, numbered steps) restyle the instructions without changing the meaning, and the **Response layout** box holds a template students can start from. Students get *Format with AI* on their own answer (with a before/after preview and Undo). The generator's results each have a **Refine** box too.
- **Linked videos** (no copy): in a lesson use **Link file…**, or in the import wizard use **Link videos in place…** / **Link a folder in place…**. The video plays straight from where it already is on your PC. Compress or replace the file later and it works again with no re-upload, as long as the path and file name stay the same. Moved it? Settings → Linked videos → *Find them in a folder…*. Linking needs the native file picker (Windows/macOS, or `zenity` on Linux); dragging files into the browser can't reveal their location, so those are copied as before.
- **Auto-organize** regroups lessons you already have (with undo).
- **Links**: a URL on its own line in a text note becomes a link block; flip **Embed** to show YouTube/Vimeo/Loom/Google Drive/images/video files inline.
- **AI**: Settings → pick Ollama / LM Studio / any OpenAI-compatible server, hit *Connect & list models*. Homework → write your answer → *Get AI feedback*. Add private grading notes per assignment in edit mode.

Keyboard on a lesson: `K` play/pause · `J`/`L` ∓10s · `N`/`P` next/previous · `F` fullscreen.

## Notes
- Videos must be browser-playable (MP4 H.264/AAC is safest).
- The server only listens on your own machine (127.0.0.1). To use it from another device on your network: `HOST=0.0.0.0 node server.js` (anyone on that network could then open it).
- Your AI API key (if any) is stored in plain text in `data/db.json`.

## Credits
Bundles the Inter typeface (SIL Open Font License 1.1), see `public/fonts/LICENSE.txt`.
