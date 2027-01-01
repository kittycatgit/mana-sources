# Changelog

Notable changes to the extensions in this repository, grouped by extension —
each one versions independently (see `info.version` in its `main.ts`). Dates
are UTC. Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Mkissa (current: v1.0.3)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Manhwa and manhua open as scrolling webtoons instead of right-to-left paged manga.
- A series' format follows the site's own label, falling back to the country it came from.

### 2026-09-09

- New source for mkissa.to.
- Home page carries Trending, Latest Updates, Popular, Top Rated, Most Saved, Latest Manhwa and Latest Manhua.
- Search filters by genre (include and exclude), origin and release year, and sorts eight ways.
- A setting picks the translated or the untranslated run of a series.
## Mangak (current: v1.0.2)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Reads mangak.io through the API its own pages call.
- Home: Trending Today, Latest Updates, Recently Added, Most Followed, Most Read This Week, Highest Rated and Longest Series.
- Search filters by genre, status, type, content rating, demographic, format and chapter count, and sorts ten ways.
- Opening a mangak.io link goes straight to the title.
## Hitomi (current: v1.5.6)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.
- Fixed keyword search returning an error when a language is set in settings.
- Fixed the home rows and the browse listings stopping after a handful of titles.
- Fixed page two of any listing failing with "cannot decode raw data".

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Back to the 1.5.2 source.

### 2026-09-09

- Artist CG, Game CG and image sets open left-to-right as stills; doujinshi and manga still open right-to-left.

### 2026-09-09

- A home row the site returns nothing for is left off the page instead of shown as "No Results".

### 2026-09-09

- Home rows and search pages holding an older gallery come back filled instead of empty.
- Tags carry their ♀ and ♂ marker on every gallery.

### 2026-09-09

- Every listing pages through the whole site instead of stopping at 25 titles.
- Search and every listing can be ordered by date added or by the day's, week's, month's or year's most read.
- Home: Popular Today, Just Added, Popular This Week, Popular This Month, Popular This Year, Doujinshi, Manga, Artist CG, Game CG, Image Sets.
- Search takes several terms at once, and a tag, type or language filter narrows a typed query rather than replacing it.
- Nothing opens a WebView any more, on the home page or in search.

### 2026-09-09

- A search or Popular row that fails in the WebView says why, instead of showing a shorter list.

### 2026-09-09

- Popular rows and search load a script-free page of the site instead of its home page.

### 2026-09-09

- The home page shows at once with the feed rows filled; the Popular rows fill in after.

### 2026-09-09

- Popular rows and search read through the WebView again.

### 2026-09-09

- The four Popular rows are on the home page on every device.
- Search and the Popular rows no longer open a WebView.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.
- The Popular rows fetch only the twelve titles they show.

### 2026-09-08

- Added Popular Today, Popular This Week, Popular This Month and Popular This Year.
- Those four rows need a WebView; without one they are left off rather than shown empty.

### 2026-09-07

- Search runs the site's own search: several words narrow each other, `-word` excludes,
  and `namespace:value` works.
- Search results page instead of returning one 25-entry feed.
- A query matching nothing returns an empty page instead of an error card.
- An exactly-named term wins over a longer one containing it — "dragon ball" no longer
  resolves to `dragon ball z`.
- New Language setting covering all 45 languages, applied to the home page and search.
- New in English only appears when no language is set.

### 2026-09-06

- Reads hitomi.la through its Atom feeds, gallery JSON and tag index; every page on the
  site renders client-side and arrives empty.
- Listings are 25 galleries deep and report `isLastPage` on the first page.
- Home: Just Added, New in English, Doujinshi, Manga, Game CG. Artist CG left out — it
  shares roughly 70% of Just Added.
- Search matches one term at a time, the way the site's own box does. Gallery titles are
  not searchable.
- Type and Language filters, all 45 languages. No sort options — every feed is
  newest-first.
- Chapter images need the site as referer.

## Mangaball (current: v1.4.1)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Follows the site to mangaball.com and reads its new API; nothing needs a session any more.
- Home page carries Featured, Recommended, Latest Updates, Recently Added, Top Rated, Most Read Today / This Week / This Month, Most Viewed, Manga / Manhwa / Manhua / Comics Updates and Finished Series.
- Search sorts by latest chapter, last update, date added, views, rating or title.
- Title pages carry alternative titles, credits and the MyAnimeList id.
- Latest Updates follows the chapter-language setting.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

## Nhentai (current: v1.3.0)

### 2026-10-30
- Added an API key setting; a key from your nhentai account doubles how many requests the site allows a minute.
- When the site refuses a request for asking too often, the error now says so and how long to wait.
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

## Mangafire (current: v1.2.4)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Opening the source again reuses its session instead of reloading the home page.

### 2026-09-08 — Most Read rows no longer time out

- Fixed the four Most Read rows showing an error card while the rest of the home page
  loaded, when the site's cache for one of their time windows had expired.
- The Most Read rows show twelve titles, the number the site itself asks for.

### 2026-09-08 — Rows no longer fail once the home page has loaded

- Fixed every row failing with "did not issue a session" after the app had loaded the home
  page once.

### 2026-09-08 — One session for the whole home page

- The home page's rows now share one session instead of each fetching their own, so
  opening the source is faster and rows no longer fail with "did not issue a session".

### 2026-09-08

- Added Recommended Titles, Most Read Today, This Week, This Month and This Year, Most Viewed Today, This Month and This Year, Manga Updates and Comics Updates.
- Chapters show which group scanned them, with a link to the group.
- Chapter titles no longer repeat the group name.
- Spanish (Latin America) chapters report `es-419`.

### 2026-09-07

- Reads mangaball.net through the endpoints its own pages call.
- Home: Featured, Latest Updates, Recently Added, Most Read Today.
- Search: title query, genres, status, type and the site's sort orders.

### 2026-09-08

- Added Popular of All Time, or Popular Today when a reading language is set.
- Added Trending Today, This Week and This Month, Hot, Most Viewed (30 days), Most Viewed (all time), Most Followed, Newest Series, A–Z and Z–A.
- Chapters show whether they are the official release or a fan translation.
- Chapter titles no longer end with “· Fan translation”.

### 2026-09-07

- Reads mangafire.to through the endpoints its own pages call.
- Home: Trending, Latest Updates, Most Viewed, Recently Added.
- Search: title query, type, status, genre and year filters, and the site's sort orders.

## Nhentai (current: v1.1.0)

### 2026-09-07 — Language setting

- New Language setting: English, Japanese, Chinese, or Translated.
- Home page and search follow it; the search screen's own language filter still wins.
- Fixed a Turnstile widget being read as a Cloudflare challenge.

### 2026-09-06

- Reads nhentai.net through its `/api/v2` endpoints; no markup is parsed.
- Home: Popular Right Now, Recently Added, Popular This Week, Manga This Month.
- Search: keyword, five sort orders, language, format, artist and parody filters,
  include/exclude across the 100 most used tags, minimum page and favourite counts.
- Each gallery is one chapter, with a summary composed from its metadata.

## Ehentai (current: v1.2.4)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Added Top This Year.
- Added a row for each of the ten front-page categories: Doujinshi, Manga, Artist CG, Game CG, Western, Non-H, Image Set, Cosplay, Asian Porn and Misc.

### 2026-09-07

- Chapters open in 7 seconds instead of 79; page URLs are resolved as each image is shown.
- New Hidden languages setting, applied to every listing and the search form's picker.
- Hiding Japanese also hides galleries with no language tag.
- Home rows page until they hold the number of tiles they advertise.
- Fixed opening a gallery failing with "No method provided".

### 2026-09-06

- Reads e-hentai.org's listings from markup and gallery metadata from `api.e-hentai.org`.
- Home: Popular Right Now, Latest Galleries, and the Yesterday, This Month and All-Time
  toplists.
- Search: keyword, ten categories, include/exclude tags, parody, translation language,
  gallery length, minimum rating, has-a-torrent, expunged-only.
- No sort control — the site offers none.
- Each gallery is one chapter.
- Pages served under HTTP 451 are accepted, so age-notice regions still work.

## Manga18fx (current: v1.2.4)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Added a Manhua row.

### 2026-09-07 — Hiding raw releases

- New Hide raw releases setting. Raw editions are dropped from every listing and the
  Manhwa Raw row is hidden; a raw title already in a library still opens.
- A listing decides it has reached the end from the page it fetched, not from what
  survived filtering.

### 2026-09-06

- Reads manga18fx.com's markup.
- Home: Popular Manhwa, Latest Updates, Manhwa Raw, Uncensored.
- Search: title query and genre picker. The site cannot combine them, so a genre applies
  only when the search box is empty.
- Content type comes from the genre tags; the site's own Type row reads Manhwa on
  everything.

## Imhentai (current: v1.1.2)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-09

- New Languages setting, applied to every home row and to searches that pick no language.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Fixed the second challenged gallery in a session failing to open.

### 2026-09-06

- Reads imhentai.xxx through `/search/`, the one route Cloudflare does not challenge.
- Home: Popular Now, Latest Uploads, Top Rated, New Manga, New Western, New Artist CG.
- Most Downloaded left out — it shares 55% of its titles with Popular.
- Search: comma-separated tags, four sort orders, category and language facets.
- A gallery is one chapter; status is COMPLETED unless the title says `[ongoing]`.
- Page extensions come from each gallery's own manifest, which mixes webp and jpg.
- `getContent`, `getChapters` and `getChapterData` SKIP under `npm run verify` — they read
  a challenged route. All three were checked against gallery HTML captured from a browser.

## Madaradex (current: v1.2.2)

### 2027-01-01
- A security check that needs a tap now opens the chapter in the app's browser instead of failing.
- Chapters open on the device: the reading session runs whole inside the page that verifies it, and a check that needs a tap is handed to the app's browser.
- Rebuilt for the site's new design: home rows, search, title pages and chapter lists read again.
- Chapters open again; the site now verifies each reading session before it serves pages.
- Chapter lists carry every chapter, not only the newest eighty.
- Added Popular Today, Popular This Month, Most Viewed and Completed Series rows.
- Added Type, Minimum rating and Uncensored filters, and Popular, Oldest and Z–A sort orders.
- Chapter dates are exact rather than rounded to the day.

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Added Trending and A–Z.

### 2026-09-06

- Reads madaradex.org through the `admin-ajax.php` endpoints its own pages call.
- Home: New Manga, Latest, Most Viewed, Top Rated.
- Chapter images carry the site as referer plus the `mdx_fp`/`mdx_auth` cookies the CDN
  requires.

## Weebcentral (current: v1.2.6)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- A chapter list the site refuses is asked for again after a pause, for up to a minute, instead of straight away — library updates no longer fail on the first attempt.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-15

- Checking a library for updates no longer fails some titles with "Too Many Requests"; chapter lists are asked for one at a time. Reading and browsing are unchanged.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Added Hot This Week, Hot This Month, All-Time Most Viewed, Recently Added, Most Subscribed and Recommendations.

### 2026-09-07

- Fixed the title view offering the newest chapter as the place to start.

### 2026-09-06

- Reads weebcentral.com through the htmx endpoints its own pages call.
- Home: Hot Updates, Latest Updates, Most Popular, Popular Webtoons.
- Search: title, author, type and status pickers, include/exclude tags, the Official
  Translation / Anime Adaptation / Adult Content toggles, six sort orders either way.
- Asks the site for non-adult results when the app's content rating requires it.

## Hiperdex (current: v1.2.4)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.
- Covers and pages load through the source's own request client.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-08

- Added Latest Manga and Recently Updated.
- Trending rows show fifteen tiles, like every other row.

### 2026-09-08

## Hiperdex (current: v1.0.1)

### 2026-09-08

- Chapter-count badges are written as text, for `@mana-app/types@0.0.26`.

### 2026-09-06

- Reads hiperdex.com through its tRPC API; the site is a client-rendered SPA with no
  content in its markup.
- Home: Trending Today, Latest Updates, Most Popular, Top Rated, Recently Added.
- Search: title query, seven sort orders, and type, status, rating and genre filters. The
  status picker adds "Releasing", which the site's own panel omits.
- Covers and chapter images carry the site as referer.

## Tailspace (current: v1.1.5)

### 2026-10-30
- Typing a keyword inside a home row's listing now searches for it instead of showing the row again.

### 2026-10-26

- Rebuilt for the current Mana release, which replaced how sources talk to the network.

### 2026-09-09

- Comics open in the left-to-right paged comic reader instead of right-to-left manga.

### 2026-09-09

- Home rows load one at a time again, as the app asks for them.

### 2026-09-09

- The home page arrives with every row already filled.

### 2026-09-05 — Home page

- Home rows are Popular, Recently Updated and Top Rated, capped to a row's worth of tiles.
- Dropped the Featured hero — one comic repeated across the whole carousel.

### 2026-09-05

- Reads tailspace.com through its React Router loader endpoints.
- Search: title/artist query, the four site categories, include/exclude tags, four sort
  orders.
- Each comic is one chapter.
