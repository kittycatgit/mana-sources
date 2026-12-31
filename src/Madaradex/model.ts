import {
  ContentType,
  PublicationStatus,
  ReadingMode,
  SearchMenuPicker,
  SearchTextField,
  SearchToggle,
  type Option,
  type SearchListField,
  type SortOption,
} from "@mana-app/types";

export const BASE_URL = "https://madaradex.org";
export const TITLE_ROUTE = "title";
export const INDEX_PATH = "/all/";
export const PAGE_SIZE = 24;
export const CHAPTERS_PER_PAGE = 80;

/** The reader-access handshake that every chapter's images are gated behind. */
export const ACCESS_PATH = "/mdx-reader-access/";
export const IMAGE_PREFIX = "/mdx-reader-image/";
export const ACCESS_SCHEME = 8;
export const CHALLENGE_LABEL = "reader-document-challenge-v1";
export const IMAGE_LABEL = "reader-image-v1";
export const READER_COOKIE_PREFIX = "__Host-mdx_";

/** How many page downloads a second the site's own reader allows itself. */
export const IMAGE_REQUESTS_PER_SECOND = 4;

/** Seconds a grant is trusted short of its own expiry, so a page never arrives on a dead one. */
export const GRANT_MARGIN_S = 15;

/** How long a fetched title page is reused for, covering the `getContent`/`getChapters` pair. */
export const TITLE_CACHE_MS = 60_000;

export const FilterID = {
  Genres: "genres",
  MatchAllGenres: "match",
  Type: "type",
  Status: "status",
  Adult: "nsfw",
  Author: "author_q",
  Artist: "artist_q",
  MinRating: "min_rating",
} as const;

/** `order` values, taken from the browse page's own sort menu. */
export const SortID = {
  Latest: "latest",
  New: "new",
  Oldest: "oldest",
  PopularToday: "popular_day",
  PopularWeek: "popular",
  PopularMonth: "popular_month",
  Views: "views",
  Rating: "rating",
  AZ: "az",
  ZA: "za",
} as const;

export const ListID = {
  New: "new",
  Latest: "latest",
  PopularToday: "popular_day",
  PopularMonth: "popular_month",
  Views: "views",
  Completed: "completed",
  Alphabetical: "az",
} as const;

/** The picker row meaning "do not send the parameter". */
export const ANY = "any";

export const SORT_OPTIONS: SortOption[] = [
  { id: SortID.Latest, title: "Latest Update", isDefault: true, isOrderable: false },
  { id: SortID.New, title: "Newest Titles", isOrderable: false },
  { id: SortID.PopularToday, title: "Popular Today", isOrderable: false },
  { id: SortID.PopularWeek, title: "Popular This Week", isOrderable: false },
  { id: SortID.PopularMonth, title: "Popular This Month", isOrderable: false },
  { id: SortID.Views, title: "Most Viewed", isOrderable: false },
  { id: SortID.Rating, title: "Highest Rated", isOrderable: false },
  { id: SortID.AZ, title: "Title (A–Z)", isOrderable: false },
  { id: SortID.ZA, title: "Title (Z–A)", isOrderable: false },
  { id: SortID.Oldest, title: "Oldest Titles", isOrderable: false },
];

export const TYPE_OPTIONS: Option[] = [
  { id: ANY, title: "Any" },
  { id: "Manga", title: "Manga" },
  { id: "Manhwa", title: "Manhwa" },
  { id: "Manhua", title: "Manhua" },
  { id: "Webtoon", title: "Webtoon" },
  { id: "Other", title: "Other" },
];

export const STATUS_OPTIONS: Option[] = [
  { id: ANY, title: "Any" },
  { id: "on-going", title: "Ongoing" },
  { id: "end", title: "Completed" },
  { id: "on-hold", title: "On Hold" },
  { id: "canceled", title: "Cancelled" },
];

export const ADULT_OPTIONS: Option[] = [
  { id: ANY, title: "Any" },
  { id: "exclude", title: "Hide adult titles" },
  { id: "only", title: "Adult titles only" },
  { id: "uncensored", title: "Uncensored only" },
];

export const RATING_OPTIONS: Option[] = [
  { id: ANY, title: "Any" },
  { id: "3", title: "3 stars and up" },
  { id: "4", title: "4 stars and up" },
  { id: "4.5", title: "4.5 stars and up" },
];

export const SEARCH_FIELDS: SearchListField[] = [
  SearchToggle({
    id: FilterID.MatchAllGenres,
    title: "Match all genres",
    subtitle: "Off matches a title carrying any of them",
  }),
  SearchMenuPicker({ id: FilterID.Type, title: "Type", options: TYPE_OPTIONS }),
  SearchMenuPicker({ id: FilterID.Status, title: "Status", options: STATUS_OPTIONS }),
  SearchMenuPicker({ id: FilterID.Adult, title: "Adult content", options: ADULT_OPTIONS }),
  SearchMenuPicker({ id: FilterID.MinRating, title: "Minimum rating", options: RATING_OPTIONS }),
  SearchTextField({ id: FilterID.Author, title: "Author", placeholder: "Author name" }),
  SearchTextField({ id: FilterID.Artist, title: "Artist", placeholder: "Artist name" }),
];

export const STATUS_BY_SLUG: Record<string, PublicationStatus> = {
  "on-going": PublicationStatus.ONGOING,
  end: PublicationStatus.COMPLETED,
  canceled: PublicationStatus.CANCELLED,
  "on-hold": PublicationStatus.HIATUS,
};

/** The type badge on a title, with the `Tag(s)` block as the fallback for "Other". */
export const CONTENT_TYPE_BY_LABEL: Record<string, ContentType> = {
  manga: ContentType.MANGA,
  manhwa: ContentType.MANHWA,
  manhua: ContentType.MANHUA,
  webtoon: ContentType.MANHWA,
};

export const READING_MODE_BY_TYPE: Record<number, ReadingMode> = {
  [ContentType.MANGA]: ReadingMode.PAGED_MANGA,
  [ContentType.MANHWA]: ReadingMode.WEBTOON,
  [ContentType.MANHUA]: ReadingMode.WEBTOON,
};

/** Genres whose presence marks a title as mature when it carries no adult badge. */
export const MATURE_GENRES: readonly string[] = ["mature", "ecchi", "harem", "yuri"];

export type BrowseQuery = {
  page: number;
  query?: string;
  sort?: string;
  genres?: readonly string[];
  matchAllGenres?: boolean;
  type?: string;
  status?: string;
  adult?: string;
  minRating?: string;
  author?: string;
  artist?: string;
};
