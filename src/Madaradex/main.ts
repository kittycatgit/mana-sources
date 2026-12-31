import {
  CatalogRating,
  ContentRating,
  ContentType,
  DefinedLanguages,
  HttpClient,
  SearchMultiPickerSheet,
  SectionStyle,
  additionalInfo,
  type Chapter,
  type ChapterData,
  type ChapterSource,
  type Content,
  type CoverRequestHandler,
  type Highlight,
  type Option,
  type PageLink,
  type PageLinkResolver,
  type PageRequestHandler,
  type PageSection,
  type PagedSearchResult,
  type ResolvedPageSection,
  type SearchForm,
  type SearchProvider,
  type SearchRequest,
  type SortOption,
  type SourceConfig,
  type SourceContext,
  type SourceInfo,
  type StaffItem,
  type Tag,
} from "@mana-app/types";
import { load, type Cheerio, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";

import { ReaderAccess, pageCountIn, readerConfigIn } from "./access.ts";
import { HTML_ACCEPT, acceptStatus, buildClient, buildImageClient } from "./client.ts";
import {
  FilterReader,
  buildSearchForm,
  listResults,
  pageOf,
  resolveSection,
  resolveSortId,
  toPageSections,
  withQuery,
  type SectionSpec,
} from "./forms/index.ts";
import {
  ANY,
  BASE_URL,
  CHAPTERS_PER_PAGE,
  CONTENT_TYPE_BY_LABEL,
  FilterID,
  IMAGE_REQUESTS_PER_SECOND,
  INDEX_PATH,
  ListID,
  MATURE_GENRES,
  PAGE_SIZE,
  READING_MODE_BY_TYPE,
  SEARCH_FIELDS,
  SORT_OPTIONS,
  STATUS_BY_SLUG,
  SortID,
  TITLE_CACHE_MS,
  TITLE_ROUTE,
  type BrowseQuery,
} from "./model.ts";

const info: SourceInfo = {
  id: "madaradex",
  name: "Madaradex",
  version: "1.2.0",
  description: "Pulls manga, manhwa and manhua from madaradex.org",
  website: BASE_URL,
  rating: CatalogRating.EXPLICIT,
  supportedLanguages: [DefinedLanguages.ENGLISH],
  thumbnail: "assets/icon.png",
  developers: [{ name: "Demon", github: "https://github.com/kittycatgit" }],
};

const config: SourceConfig = {
  disableUpdateChecks: false,
  cloudflareResolutionURL: BASE_URL,
  owningLinks: ["madaradex.org"],
};

class MadaradexSource
  implements
    ChapterSource,
    SearchProvider,
    PageLinkResolver,
    CoverRequestHandler,
    PageRequestHandler
{
  readonly info = info;
  readonly config = config;

  private client: HttpClient | undefined;
  private images: HttpClient | undefined;
  private genreOptions: Option[] | undefined;
  private titleCache: { contentId: string; at: number; document: CheerioAPI } | undefined;
  private readonly reader = new ReaderAccess(() => this.http);

  private get http(): HttpClient {
    this.client ??= buildClient({
      baseUrl: BASE_URL,
      requests: 3,
      interval: 1,
      accept: HTML_ACCEPT,
    });
    return this.client;
  }

  // Covers are ordinary uploads on the site. Pages are not: each request has to carry the
  // grant and a fresh signature for the reading session `getChapterData` opened, which is
  // what `ReaderAccess.prepare` adds, and the site's own reader never has more than four
  // page downloads in flight.
  private get imageHttp(): HttpClient {
    if (!this.images) {
      this.images = buildImageClient({
        referer: `${BASE_URL}/`,
        prepare: (request) => this.reader.prepare(request),
      });
      this.images.setRateLimit(IMAGE_REQUESTS_PER_SECOND, 1000);
    }
    return this.images;
  }

  private sections(adult: string | undefined): SectionSpec[] {
    return [
      {
        id: ListID.New,
        title: "New Titles",
        subtitle: "The newest series in the catalogue",
        style: SectionStyle.SimpleHero,
        limit: 10,
        load: (page) => this.browse({ page, sort: SortID.New, adult }),
      },
      {
        id: ListID.Latest,
        title: "Latest Updates",
        subtitle: "Series that just got a new chapter",
        style: SectionStyle.DetailedVerticalListGrouped,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.Latest, adult }),
      },
      {
        id: ListID.PopularToday,
        title: "Popular Today",
        subtitle: "What readers are opening right now",
        style: SectionStyle.DetailedDoubleRowPaged,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.PopularToday, adult }),
      },
      {
        id: ListID.PopularMonth,
        title: "Popular This Month",
        subtitle: "The month's most-read series",
        style: SectionStyle.DetailedTripleRowPaged,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.PopularMonth, adult }),
      },
      {
        id: ListID.Views,
        title: "Most Viewed",
        subtitle: "The titles this site opens most, all time",
        style: SectionStyle.SimpleTripleRow,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.Views, adult }),
      },
      {
        id: ListID.Completed,
        title: "Completed Series",
        subtitle: "Finished runs, the most recently updated first",
        style: SectionStyle.SimpleTripleRow,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.Latest, status: "end", adult }),
      },
      {
        id: ListID.Alphabetical,
        title: "A–Z",
        subtitle: "The whole catalogue, in alphabetical order",
        style: SectionStyle.Grid,
        limit: 15,
        load: (page) => this.browse({ page, sort: SortID.AZ, adult }),
      },
    ];
  }

  async getSearchForm(): Promise<SearchForm> {
    return buildSearchForm({
      header: "Filters",
      fields: SEARCH_FIELDS,
      tags: SearchMultiPickerSheet({
        id: FilterID.Genres,
        title: "Genres",
        subtitle: "Matches a title carrying these",
        options: await this.genres(),
      }),
      tagsHeader: "Genres",
    });
  }

  async getSortOptions(): Promise<SortOption[]> {
    return SORT_OPTIONS;
  }

  async getSectionsForPage(link: PageLink): Promise<PageSection[]> {
    return toPageSections(this.sections(this.adultCeiling(link.context)));
  }

  async resolvePageSection(link: PageLink, sectionID: string): Promise<ResolvedPageSection> {
    return resolveSection(this.sections(this.adultCeiling(link.context)), sectionID);
  }

  async search(request: SearchRequest): Promise<PagedSearchResult> {
    const ceiling = this.adultCeiling(request.context);

    const list = listResults(this.sections(ceiling), request);
    if (list) return list;

    const filters = new FilterReader(request);
    return this.browse({
      page: pageOf(request),
      query: request.query?.trim() ?? "",
      sort: resolveSortId(SORT_OPTIONS, request, SortID.Latest),
      genres: filters.options(FilterID.Genres),
      matchAllGenres: filters.toggle(FilterID.MatchAllGenres),
      type: chosen(filters.option(FilterID.Type)),
      status: chosen(filters.option(FilterID.Status)),
      adult: chosen(filters.option(FilterID.Adult)) ?? ceiling,
      minRating: chosen(filters.option(FilterID.MinRating)),
      author: filters.text(FilterID.Author),
      artist: filters.text(FilterID.Artist),
    });
  }

  async getContent(contentId: string): Promise<Content> {
    const $ = await this.titlePage(contentId);

    const title = text($("#mdxr-series-title").first());
    if (title === "") {
      throw new Error(
        `Madaradex has no title at "${contentId}". The series may have been unpublished or renamed.`,
      );
    }

    const genres = termsIn($, termGroup($, "genres"));
    const tags = termsIn($, termGroup($, "tags"));
    const all = [...genres, ...tags];
    const contentType = contentTypeOf(text($(".mdxr-series-cover .mdxr-type-badge").first()), tags);
    const mode = READING_MODE_BY_TYPE[contentType];
    const status =
      STATUS_BY_SLUG[
        $("[data-detail-field='status'] [data-series-status]").attr("data-series-status") ?? ""
      ];
    const alternatives = alternativeTitles($);

    const staff = [
      ...termsIn($, $("[data-detail-field='author']")).map((term) =>
        staffItem(term.title, "Author"),
      ),
      ...termsIn($, $("[data-detail-field='artist']")).map((term) =>
        staffItem(term.title, "Artist"),
      ),
    ].filter((item): item is StaffItem => item !== undefined);

    return {
      title,
      cover: absolute(imageSrc($(".mdxr-series-cover img").first())),
      summary: summaryOf($),
      tags: all,
      contentType,
      contentRating: ratingFor(isAdultPage($), all),
      webUrl: titleUrl(contentId),
      ...(status === undefined ? {} : { status }),
      ...(mode === undefined ? {} : { recommendedPanelMode: mode }),
      ...(alternatives.length === 0 ? {} : { additionalTitles: alternatives }),
      ...(staff.length === 0
        ? {}
        : {
            additionalInfo: [
              additionalInfo.staff.section({
                id: "credits",
                title: "Credits",
                hasMore: false,
                items: staff,
              }),
            ],
          }),
    };
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const first = await this.titlePage(contentId);
    const pages = chapterPagesOf(first);
    const documents = [first];
    for (let page = 2; page <= pages; page++) {
      documents.push(await this.page(chapterListUrl(contentId, page)));
    }

    // Every list page is newest-first and `index` has to run from the first chapter, so
    // the rows are gathered in site order and reversed once before anything is numbered.
    const rows = documents.flatMap(($) =>
      $("li.wp-manga-chapter")
        .toArray()
        .map((node) => $(node)),
    );
    rows.reverse();

    const chapters: Chapter[] = [];
    const seen = new Set<string>();
    for (const entry of rows) {
      const link = entry.find("a[href]").first();
      const chapterId = lastSegment(link.attr("href"));
      if (chapterId === "" || seen.has(chapterId)) continue;
      seen.add(chapterId);

      const name = entry.find(".mdxr-chapter-name").first();
      const title = text(name) || text(link);
      chapters.push({
        chapterId,
        number: chapterNumber(name.attr("data-chapter-number"), title, chapters.length + 1),
        index: chapters.length,
        date: releaseDate(entry, name) ?? new Date(0),
        language: DefinedLanguages.ENGLISH,
        title: title || `Chapter ${chapters.length + 1}`,
        webUrl: chapterUrl(contentId, chapterId),
      });
    }

    if (chapters.length === 0) {
      throw new Error(
        `Madaradex lists no chapters for "${contentId}". The series may have been unpublished or renamed.`,
      );
    }
    return chapters;
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    const url = chapterUrl(contentId, chapterId);
    const html = await (await this.http.get(url, acceptStatus(404))).text();

    const reader = readerConfigIn(html);
    if (!reader) {
      throw new Error(
        `Madaradex returned no pages for "${chapterId}" of "${contentId}". The chapter may have been removed.`,
      );
    }

    const access = await this.reader.open(url, reader.claim, reader);
    const listed = pageCountIn(html);
    if (listed > 0 && access.pages.length < listed) {
      throw new Error(
        `Madaradex granted ${access.pages.length} of the ${listed} pages in "${chapterId}"; reopen the chapter.`,
      );
    }
    return { pages: access.pages.map((pageUrl) => ({ url: pageUrl })) };
  }

  getCoverTransport(): HttpClient {
    return this.imageHttp;
  }

  getPageTransport(): HttpClient {
    return this.imageHttp;
  }

  private async browse(query: BrowseQuery): Promise<PagedSearchResult> {
    const $ = await this.page(browseUrl(query));
    const results = highlightsFrom($);
    const pages = totalPages($);

    return {
      results,
      isLastPage: results.length < PAGE_SIZE || query.page >= pages,
    };
  }

  /** The browse form lists every genre with the id its filter takes. */
  private async genres(): Promise<Option[]> {
    if (this.genreOptions) return this.genreOptions;

    const $ = await this.page(`${BASE_URL}${INDEX_PATH}?mdxr_index=1`);
    const options = $("select[name^='genre_state[']")
      .toArray()
      .map((node) => {
        const select = $(node);
        const id = /genre_state\[(\d+)\]/.exec(select.attr("name") ?? "")?.[1] ?? "";
        const label = select.closest("label");
        const title = text(label.clone().children().remove().end());
        return { id, title };
      })
      .filter((option) => option.id !== "" && option.title !== "");

    if (options.length === 0) {
      throw new Error(
        "Madaradex published no genre list on its browse page; the filter cannot be built.",
      );
    }

    this.genreOptions = options;
    return options;
  }

  /**
   * The first page of the chapter list is inline on the title page, so `getContent` and
   * `getChapters` would otherwise fetch the same document twice back to back. The window is
   * short enough that a chapter posted between the two calls is the only thing it can hide.
   */
  private async titlePage(contentId: string): Promise<CheerioAPI> {
    const cached = this.titleCache;
    if (cached?.contentId === contentId && Date.now() - cached.at < TITLE_CACHE_MS) {
      return cached.document;
    }

    const document = await this.page(titleUrl(contentId));
    this.titleCache = { contentId, at: Date.now(), document };
    return document;
  }

  private async page(url: string): Promise<CheerioAPI> {
    // Paging past the last page answers 404 with an empty listing, which is the end of
    // the list rather than a failure — the parsers report zero rows for it either way.
    const response = await this.http.get(url, acceptStatus(404));
    return load(await response.text());
  }

  /**
   * The host's rating policy has no equivalent on this site beyond its own adult flag, so
   * a policy that permits nothing above SUGGESTIVE becomes `nsfw=exclude`.
   */
  private adultCeiling(context: SourceContext | undefined): string | undefined {
    const allowed = context?.allowedContentRatings;
    if (!allowed || allowed.length === 0) return undefined;
    const mature =
      allowed.includes(ContentRating.MATURE) || allowed.includes(ContentRating.EXPLICIT);
    return mature ? undefined : "exclude";
  }
}

// -- site shapes -------------------------------------------------------------

function titleUrl(contentId: string): string {
  return `${BASE_URL}/${TITLE_ROUTE}/${encodeURIComponent(contentId)}/`;
}

function chapterUrl(contentId: string, chapterId: string): string {
  return `${titleUrl(contentId)}${encodeURIComponent(chapterId)}/`;
}

function chapterListUrl(contentId: string, page: number): string {
  return withQuery(titleUrl(contentId), { mdxr_chapter_page: String(page) });
}

/** A picker's "Any" row means "omit the parameter", which is not a value the site takes. */
function chosen(value: string): string | undefined {
  return value === "" || value === ANY ? undefined : value;
}

/**
 * `withQuery` builds a `Record`, so the `genre_state[<id>]` keys the browse form sends are
 * appended by hand. `mdxr_index=1` is what makes `/all/` answer with the filterable index
 * rather than the theme's static page.
 */
function browseUrl(query: BrowseQuery): string {
  const url = withQuery(`${BASE_URL}${INDEX_PATH}`, {
    mdxr_index: "1",
    q: query.query || undefined,
    order: query.sort,
    type: query.type,
    status: query.status,
    nsfw: query.adult,
    min_rating: query.minRating,
    author_q: query.author || undefined,
    artist_q: query.artist || undefined,
    match: (query.genres ?? []).length > 0 ? (query.matchAllGenres ? "all" : "any") : undefined,
    mdxr_page: query.page > 1 ? String(query.page) : undefined,
  });

  const genres = (query.genres ?? []).map(
    (genre) => `genre_state%5B${encodeURIComponent(genre)}%5D=include`,
  );
  return [url, ...genres].join("&");
}

function totalPages($: CheerioAPI): number {
  const label = text($(".mdxr-index-page-count").first());
  const parsed = /of\s+([\d,]+)/i.exec(label)?.[1];
  if (parsed === undefined) return 1;
  const pages = Number.parseInt(parsed.replace(/,/g, ""), 10);
  return Number.isFinite(pages) && pages > 0 ? pages : 1;
}

/**
 * `Page 1 of 12 (925 chapters)` in the paging toolbar — the `<nav>`, not the "find a
 * chapter" `<form>` that shares its class. A short series has no paging toolbar at all.
 */
function chapterPagesOf($: CheerioAPI): number {
  const label = text($("nav.mdxr-chapter-toolbar").first());
  const parsed = /page\s+\d+\s+of\s+(\d+)/i.exec(label)?.[1];
  const pages = Number.parseInt(parsed ?? "", 10);
  if (Number.isFinite(pages) && pages > 0) return pages;
  return $("li.wp-manga-chapter").length >= CHAPTERS_PER_PAGE ? 2 : 1;
}

function highlightsFrom($: CheerioAPI): Highlight[] {
  const results: Highlight[] = [];

  for (const node of $("article.mdxr-card").toArray()) {
    const row = $(node);
    const link = row.find(".mdxr-card-copy h3 a").first();
    const id = lastSegment(link.attr("href"));
    const title = text(link);
    if (id === "" || title === "") continue;

    const subtitle = [
      text(row.find(".mdxr-chapter-shortcut-name").first()),
      text(row.find(".mdxr-list-status").first()),
      scoreOf(row),
    ]
      .filter(Boolean)
      .join(" · ");

    results.push({
      id,
      title,
      cover: absolute(imageSrc(row.find("img.mdxr-cover").first())),
      webUrl: titleUrl(id),
      ...(subtitle === "" ? {} : { subtitle }),
    });
  }

  return results;
}

function scoreOf(row: Cheerio<AnyNode>): string {
  const score = text(row.find(".mdxr-card-rating").first());
  return score === "" ? "" : `★ ${score}`;
}

function summaryOf($: CheerioAPI): string {
  const content = $("#mdxr-summary-text").first();
  const paragraphs = content
    .find("p")
    .toArray()
    .map((node) => text($(node)))
    .filter(Boolean);

  // `.text()` on the container runs the paragraphs together into one wall of prose.
  return paragraphs.length > 0 ? paragraphs.join("\n\n") : text(content);
}

function alternativeTitles($: CheerioAPI): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const node of $(".mdxr-alternative-titles bdi").toArray()) {
    const title = text($(node));
    if (title === "" || seen.has(title)) continue;
    seen.add(title);
    titles.push(title);
  }
  return titles;
}

function isAdultPage($: CheerioAPI): boolean {
  return $(".mdxr-series-cover .mdxr-age-badge[data-main-badge='adult']").length > 0;
}

function contentTypeOf(badge: string, tags: readonly Tag[]): ContentType {
  const labelled = CONTENT_TYPE_BY_LABEL[badge.toLowerCase()];
  if (labelled !== undefined) return labelled;
  for (const tag of tags) {
    const type = CONTENT_TYPE_BY_LABEL[tag.title.toLowerCase()];
    if (type !== undefined) return type;
  }
  return ContentType.MANGA;
}

function ratingFor(adult: boolean, tags: readonly Tag[]): ContentRating {
  if (adult) return ContentRating.EXPLICIT;
  const names = tags.map((tag) => tag.title.toLowerCase());
  return MATURE_GENRES.some((genre) => names.includes(genre))
    ? ContentRating.MATURE
    : ContentRating.SAFE;
}

function staffItem(name: string, role: string): StaffItem | undefined {
  const trimmed = name.trim();
  if (trimmed === "") return undefined;
  return additionalInfo.staff.item({ id: `${role}:${trimmed}`, title: trimmed, subtitle: role });
}

// -- parsing -----------------------------------------------------------------

function text(node: Cheerio<AnyNode>): string {
  return node.text().replace(/\s+/g, " ").trim();
}

function imageSrc(node: Cheerio<AnyNode>): string {
  const attributes = ["data-src", "data-original", "data-lazy-src", "srcset", "src"];
  for (const attribute of attributes) {
    const value = node.attr(attribute)?.trim();
    if (!value) continue;
    const first = value.split(",")[0]?.trim().split(/\s+/)[0];
    if (first) return first;
  }
  return "";
}

function absolute(raw: string): string {
  const value = raw.replace(/\\\//g, "/").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("/")) return `${BASE_URL}${value}`;
  return `${BASE_URL}/${value}`;
}

function lastSegment(href: string | undefined): string {
  const path = (href ?? "").split(/[?#]/)[0] ?? "";
  const segments = path.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  return last.startsWith("http") ? "" : decodeURIComponent(last);
}

/** A title's genres and tags each sit in a `.mdxr-term-group`, preview and overflow alike. */
function termGroup($: CheerioAPI, group: string): Cheerio<AnyNode> {
  return $(`.mdxr-term-group[data-term-group='${group}']`).first();
}

function termsIn($: CheerioAPI, block: Cheerio<AnyNode>): Tag[] {
  const names = block
    .find("a")
    .toArray()
    .map((node) => text($(node)));

  const seen = new Set<string>();
  const terms: Tag[] = [];
  for (const name of names) {
    if (name === "" || seen.has(name)) continue;
    seen.add(name);
    terms.push({ id: name, title: name });
  }
  return terms;
}

function chapterNumber(marked: string | undefined, title: string, fallback: number): number {
  const declared = Number.parseFloat(marked ?? "");
  if (Number.isFinite(declared)) return declared;
  const titled = /(?:chapter|ch\.?|#)\s*(\d+(?:\.\d+)?)/i.exec(title);
  if (titled?.[1]) return Number.parseFloat(titled[1]);
  const trailing = /(\d+(?:\.\d+)?)\s*$/.exec(title);
  if (trailing?.[1]) return Number.parseFloat(trailing[1]);
  return fallback;
}

/**
 * A row carries the release twice: a unix timestamp on the name and an ISO-like `datetime`
 * (`2026-10-18 01:33:54`, UTC) on the `<time>`. The timestamp is read first and the
 * `datetime` is the fallback, with its space turned into the `T` that `Date` requires.
 */
function releaseDate(entry: Cheerio<AnyNode>, name: Cheerio<AnyNode>): Date | undefined {
  const stamp = Number.parseInt(name.attr("data-chapter-release") ?? "", 10);
  if (Number.isFinite(stamp) && stamp > 0) return new Date(stamp * 1000);

  const iso = (entry.find("time[datetime]").first().attr("datetime") ?? "").trim();
  if (iso === "") return undefined;
  const parsed = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso.replace(" ", "T")}Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export class Target extends MadaradexSource {}
