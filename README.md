# Timed Notes

Timed Notes is an Obsidian plugin for creating casework notes with daily and weekly navigation.

## Use

Install the plugin in `.obsidian/plugins/timed-notes/` with `main.js` and `manifest.json`, then enable **Timed Notes** in Obsidian settings. Use the clock button in the file explorer sidebar, the clock icon in the ribbon, or the **Create timed note** command.

Notes are stored under `Notater/Uke NN/Ukedag DD.MM/`, for example `Notater/Uke 52/Lørdag 26.12/`. The day-folder name omits the year; the note itself and daily overview retain the full date. Note filenames use Windows-safe times such as `0930.md`, while daily index links display them as `09:30`. New notes start with editable `Navn`, `Firma`, and `Annet` properties, a Norwegian date/time callout, a `# NOTATNAVN` heading, and a `Notater` section. The daily `Daglige notater.md`, weekly `Ukentlig oversikt.md`, and root `Tidsnotater.md` indexes are maintained by the plugin. Existing `notes/Week NN` folders and English index filenames are renamed to their Norwegian equivalents when the next timed note is created. When another note is created on the same day, the previous note's filename is updated to include its ending time.

## Development

- `npm install`
- `npm run dev` for a development build
- `npm run build` for a production build and TypeScript check
