# Languages

The English pages in the top folder (`index.html`, `work.html`, `about.html`,
`contact.html`) are the source. Every other language is made from them.

## How it works

- `languages.json` lists the languages, their web address code (`/fr`, `/pt`, ...)
  and their name in their own language.
- `translations/en.json` holds every piece of English text on the site.
  The build writes it for you.
- `translations/<code>.json` holds the same pieces in that language.
- `build.py` reads the English pages, swaps in each translation and writes
  `/<code>/index.html`, `/<code>/work.html` and so on. It also adds the language
  switch and a new `sitemap.xml`.

Only the English site shows in Google search. Every translated page has a
"noindex" tag, the sitemap lists the English pages only, and no page points
search engines at the translations. Visitors still reach them with the switch.

Names stay as they are in every language: SonderScene, Jefte Mulamba, film
titles, client names, email addresses and social handles.

## After you change English text

1. Edit the English page as usual.
2. Run `python3 i18n/build.py`.
3. It prints, for each language, how many pieces of text are still in English.
   Those pieces show in English on that language's pages until they are
   translated. Nothing breaks.
4. To see what still needs translating: `python3 i18n/build.py --todo fr`.
   Add the translations to `translations/fr.json` (same ids) and run the build
   again.
5. Commit the English page, the translation files and the generated folders
   together.

Text inside a piece keeps its links and styling with markers like `<x1>…</x1>`.
A translation must keep the same markers, or the build skips it and keeps the
English.

## Adding a language

Add it to `languages.json`, add `translations/<code>.json`, and run the build.
Scripts that need their own font (Arabic, Hindi, Chinese, Japanese, Korean,
Russian) also get a font line in `languages.json` and a few lines at the end of
`css/style.css`.
