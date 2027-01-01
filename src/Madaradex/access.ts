import { CloudflareError } from "@mana-app/types";

import {
  ACCESS_PATH,
  ACCESS_SCHEME,
  BASE_URL,
  IMAGE_PREFIX,
  PARALLEL_PAGE_DOWNLOADS,
  READER_PAGE_PATH,
  READER_TIMEOUT_S,
} from "./model.ts";

/**
 * The site's `madaradex-core` image protection. A chapter page carries no image URLs, only a
 * `data-mdx-chapter-claim` shared by its pages; the site's reader turns that into a
 * short-lived grant through `/mdx-reader-access/` and signs every page request with a key
 * it generated for the occasion:
 *
 *   1. POST `reader_step=challenge` with the claim and a P-256 public key → a challenge id,
 *      and an `HttpOnly` cookie bound to it.
 *   2. Sign `reader-document-challenge-v1|origin|claim|challenge`; obtain a Cloudflare
 *      Turnstile token whose `cData` is the SHA-256 of that signature.
 *   3. POST `reader_step=grant` with the signature and the token → the grant, the page
 *      paths with one ticket each, and the reader cookies — all `HttpOnly`.
 *   4. GET each page with `X-MDX-Reader-Grant` and `X-MDX-Reader-Proof` =
 *      `timestamp.nonce.ticket.sig(reader-image-v1|grantId|timestamp|nonce|path)`, the
 *      reader cookies, and same-origin fetch metadata.
 *
 * Every step is bound to the one before it by cookies the page cannot read and the source
 * cannot be sure to carry, and Turnstile only runs in a page. So the whole session runs
 * inside one `WebViewPage` — a script-free document on the site's origin, where the
 * browser keeps the cookies, sets the fetch metadata and supplies WebCrypto — and the page
 * hands the image bytes back, one `evaluate` per page.
 */

export type ReaderConfig = {
  claim: string;
  siteKey: string;
  action: string;
  scheme: number;
};

type ReaderSettings = {
  claim: string;
  siteKey: string;
  action: string;
  scheme: number;
  accessUrl: string;
  imagePrefix: string;
  parallel: number;
};

type ReaderOpened = {
  pages: number;
};

const INTERACTION_NEEDED = "turnstile-interactive";

/**
 * Reads every page of a chapter through one reading session; base64 bytes, in page order.
 *
 * Turnstile usually passes a real WebView without anyone touching it, but not always: when
 * it asks for a tap, nobody can give it one in a hidden page, so the chapter is handed to
 * the app's own browser as a Cloudflare challenge. The user completes the site's check there,
 * and the clearance it leaves in the shared cookie jar lets the next attempt pass unseen.
 */
export async function readChapterPages(
  config: ReaderConfig,
  chapterUrl: string,
): Promise<string[]> {
  if (config.scheme !== ACCESS_SCHEME) {
    throw new Error(
      `Madaradex changed its reader protection (scheme ${config.scheme}); this version of the source reads scheme ${ACCESS_SCHEME}.`,
    );
  }

  const page = await WebViewPage.create({ timeout: READER_TIMEOUT_S });
  try {
    await page.goto(`${BASE_URL}${READER_PAGE_PATH}`, { waitUntil: "load" });
    let opened: unknown;
    try {
      opened = await page.evaluate(openReader, {
        claim: config.claim,
        siteKey: config.siteKey,
        action: config.action,
        scheme: config.scheme,
        accessUrl: `${BASE_URL}${ACCESS_PATH}`,
        imagePrefix: IMAGE_PREFIX,
        parallel: PARALLEL_PAGE_DOWNLOADS,
      });
    } catch (error) {
      if (describe(error).includes(INTERACTION_NEEDED)) throw new CloudflareError(chapterUrl);
      throw error;
    }
    const count = Number((opened as ReaderOpened | undefined)?.pages ?? 0);
    if (!Number.isInteger(count) || count <= 0) {
      throw new Error("Madaradex granted a chapter with no pages in it.");
    }

    const pages: string[] = [];
    for (let index = 0; index < count; index++) {
      const raw = await page.evaluate(readerPage, index);
      if (typeof raw !== "string" || raw === "") {
        throw new Error(`Madaradex returned an empty page ${index + 1}.`);
      }
      pages.push(raw);
    }
    return pages;
  } finally {
    await page.close();
  }
}

/** The claim and widget settings a chapter page carries, or `undefined` when it carries none. */
export function readerConfigIn(html: string): ReaderConfig | undefined {
  const claim = /data-mdx-chapter-claim="([^"]+)"/.exec(html)?.[1] ?? "";
  const raw = /var mdxImageProtection\s*=\s*(\{[^;]*\});/.exec(html)?.[1] ?? "";
  const config = safeJson<{ siteKey?: string; action?: string; scheme?: string | number }>(raw);
  if (claim === "" || !config?.siteKey || !config.action) return undefined;
  return {
    claim: decodeEntities(claim),
    siteKey: config.siteKey,
    action: config.action,
    scheme: Number(config.scheme),
  };
}

/** How many pages the chapter page itself lists, used only to confirm the grant covers them. */
export function pageCountIn(html: string): number {
  return (html.match(/data-mdx-reader-page="\d+"/g) ?? []).length;
}

// -- in the page -------------------------------------------------------------
//
// Both functions below are serialised as text and run inside the WebView: they can reach
// nothing in this module, so each carries its own helpers and types the little of the
// browser it touches. They share state through one global on the page, which lives as long
// as the WebView does — the length of `getChapterData`.

type PageBytes = ArrayBuffer | Uint8Array;
type PageBlob = { size: number; type: string };
type PageResponse = {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  blob(): Promise<PageBlob>;
};
type PageKey = object;
type PageSubtle = {
  generateKey(
    algorithm: { name: string; namedCurve: string },
    extractable: boolean,
    usages: string[],
  ): Promise<{ publicKey: PageKey; privateKey: PageKey }>;
  exportKey(format: string, key: PageKey): Promise<ArrayBuffer>;
  sign(
    algorithm: { name: string; hash: string },
    key: PageKey,
    data: PageBytes,
  ): Promise<ArrayBuffer>;
  digest(algorithm: string, data: PageBytes): Promise<ArrayBuffer>;
};
type PageElement = {
  src: string;
  async: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  appendChild(child: PageElement): void;
  remove(): void;
};
type Turnstile = {
  render(host: PageElement, options: Record<string, unknown>): string;
  execute(id: string): void;
  remove(id: string): void;
};
type ReaderState = {
  scheme: number;
  grant: string;
  id: string;
  serverTime: number;
  wallStart: number;
  signKey: PageKey;
  pages: { path: string; ticket: string }[];
  results: Promise<string>[];
};
type PageScope = {
  __mdxReader?: ReaderState;
  turnstile?: Turnstile;
  isSecureContext: boolean;
  location: { origin: string };
  crypto: { subtle: PageSubtle; getRandomValues(bytes: Uint8Array): Uint8Array };
  document: { head: PageElement; body: PageElement; createElement(tag: string): PageElement };
  fetch(url: string, init: Record<string, unknown>): Promise<PageResponse>;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
  btoa(value: string): string;
  TextEncoder: new () => { encode(value: string): Uint8Array };
  URLSearchParams: new (fields: Record<string, string>) => object;
  FileReader: new () => {
    result: unknown;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    readAsDataURL(blob: PageBlob): void;
  };
};

/**
 * Opens the reading session: generates the key, runs challenge → Turnstile → grant, and
 * starts downloading every page. Returns how many pages the grant covers.
 */
async function openReader(settings: ReaderSettings): Promise<ReaderOpened> {
  const scope = globalThis as unknown as PageScope;
  if (!scope.isSecureContext || !scope.crypto?.subtle) {
    throw new Error("Madaradex needs a secure page to verify the reader, and this one is not.");
  }
  const subtle = scope.crypto.subtle;
  const encoder = new scope.TextEncoder();

  const base64url = (bytes: PageBytes): string => {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = "";
    for (const byte of view) binary += String.fromCharCode(byte);
    return scope.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  const derSignature = (bytes: ArrayBuffer): Uint8Array => {
    const raw = new Uint8Array(bytes);
    if (raw.length !== 64) throw new Error("Madaradex reader: unexpected signature length.");
    const integer = (value: Uint8Array): number[] => {
      let start = 0;
      while (start < value.length - 1 && value[start] === 0) start++;
      const part = Array.from(value.subarray(start));
      if ((part[0] ?? 0) & 0x80) part.unshift(0);
      return [0x02, part.length, ...part];
    };
    const body = [...integer(raw.subarray(0, 32)), ...integer(raw.subarray(32))];
    return new Uint8Array([0x30, body.length, ...body]);
  };

  const sign = async (key: PageKey, message: string): Promise<string> =>
    base64url(
      derSignature(
        await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(message)),
      ),
    );

  const post = async (
    fields: Record<string, string>,
  ): Promise<{ status: number; body: unknown }> => {
    const response = await scope.fetch(settings.accessUrl, {
      method: "POST",
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new scope.URLSearchParams({
        chapter_claim: settings.claim,
        reader_public_key: publicKey,
        ...fields,
      }),
    });
    if (response.status === 429) {
      throw new Error(
        "Madaradex is rate limiting reading sessions; wait a moment and reopen the chapter.",
      );
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new Error(`Madaradex did not answer the reader handshake (HTTP ${response.status}).`);
    }
    return { status: response.status, body };
  };

  const loadTurnstile = (): Promise<Turnstile> => {
    if (scope.turnstile && typeof scope.turnstile.render === "function") {
      return Promise.resolve(scope.turnstile);
    }
    return new Promise((resolve, reject) => {
      const script = scope.document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => {
        if (scope.turnstile) resolve(scope.turnstile);
        else reject(new Error("Cloudflare Turnstile loaded without its API."));
      };
      script.onerror = () => reject(new Error("Cloudflare Turnstile could not be loaded."));
      scope.document.head.appendChild(script);
    });
  };

  const turnstileToken = async (context: string): Promise<string> => {
    const api = await loadTurnstile();
    return new Promise<string>((resolve, reject) => {
      const host = scope.document.createElement("div");
      scope.document.body.appendChild(host);
      let widgetId = "";
      let settled = false;
      const finish = (error: Error | undefined, token?: string) => {
        if (settled) return;
        settled = true;
        scope.clearTimeout(timer);
        try {
          if (widgetId !== "") api.remove(widgetId);
        } catch {
          // The widget is gone either way.
        }
        host.remove();
        if (error) reject(error);
        else resolve(token ?? "");
      };
      const timer = scope.setTimeout(
        () => finish(new Error("Cloudflare Turnstile did not answer in time.")),
        60_000,
      );
      try {
        widgetId = api.render(host, {
          sitekey: settings.siteKey,
          action: settings.action,
          cData: context,
          execution: "execute",
          appearance: "interaction-only",
          theme: "dark",
          retry: "never",
          "refresh-expired": "never",
          callback: (token: string) => finish(undefined, token),
          "before-interactive-callback": () => finish(new Error("turnstile-interactive")),
          "error-callback": () => {
            finish(new Error("Cloudflare Turnstile reported an error."));
            return true;
          },
          "expired-callback": () => finish(new Error("Cloudflare Turnstile expired.")),
          "timeout-callback": () => finish(new Error("Cloudflare Turnstile timed out.")),
        });
        api.execute(widgetId);
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    });
  };

  const keys = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
    "verify",
  ]);
  const publicKey = base64url(await subtle.exportKey("spki", keys.publicKey));

  type Challenge = {
    success?: boolean;
    data?: { challenge?: string; turnstileRequired?: boolean };
  };
  type Grant = {
    success?: boolean;
    data?: {
      grant?: string;
      expiresAt?: number;
      serverTime?: number;
      scheme?: number | string;
      pages?: unknown;
      message?: string;
      code?: string;
      retryChallenge?: boolean;
    };
  };

  let granted: Grant["data"] | undefined;
  for (let attempt = 0; attempt < 2 && !granted; attempt++) {
    const begin = await post({
      reader_step: "challenge",
      manual_verification: attempt > 0 ? "1" : "0",
    });
    const opened = begin.body as Challenge;
    const challenge = opened?.data?.challenge ?? "";
    if (begin.status !== 202 || !opened?.success || !/^[a-f0-9]{32}$/.test(challenge)) {
      throw new Error(`Madaradex did not open a reading session (HTTP ${begin.status}).`);
    }

    const signature = await sign(
      keys.privateKey,
      ["reader-document-challenge-v1", scope.location.origin, settings.claim, challenge].join("|"),
    );
    const token =
      opened.data?.turnstileRequired === false
        ? ""
        : await turnstileToken(
            base64url(await subtle.digest("SHA-256", encoder.encode(signature))),
          );

    const finish = await post({
      reader_step: "grant",
      chapter_challenge: challenge,
      reader_signature: signature,
      "cf-turnstile-response": token,
    });
    const reply = finish.body as Grant;
    if (attempt === 0 && finish.status === 403 && reply?.data?.retryChallenge) continue;
    if (
      finish.status === 403 &&
      (reply?.data?.code === "browser_required" || reply?.data?.code === "restricted")
    ) {
      throw new Error("Madaradex refuses to serve chapter images to this connection.");
    }
    if (finish.status !== 200 || !reply?.success || !reply.data?.grant) {
      const message = reply?.data?.message ? ` ${reply.data.message}` : "";
      throw new Error(
        `Madaradex did not grant access to the chapter (HTTP ${finish.status}).${message}`,
      );
    }
    granted = reply.data;
  }
  if (!granted?.grant) throw new Error("Madaradex asked for a new verification twice in a row.");
  if (Number(granted.scheme) !== settings.scheme) {
    throw new Error(
      `Madaradex issued a grant for reader scheme ${granted.scheme}, not ${settings.scheme}.`,
    );
  }

  const pages: ReaderState["pages"] = [];
  for (const entry of Array.isArray(granted.pages) ? granted.pages : []) {
    if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
      continue;
    if (entry[0].startsWith(settings.imagePrefix)) pages.push({ path: entry[0], ticket: entry[1] });
  }
  if (pages.length === 0) throw new Error("Madaradex granted a chapter with no pages in it.");

  const state: ReaderState = {
    scheme: settings.scheme,
    grant: granted.grant,
    id: granted.grant.split(".")[1] ?? "",
    serverTime: Number(granted.serverTime),
    wallStart: Date.now(),
    signKey: keys.privateKey,
    pages,
    results: [],
  };

  const toBase64 = (blob: PageBlob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new scope.FileReader();
      reader.onload = () => {
        const url = String(reader.result ?? "");
        const comma = url.indexOf(",");
        if (comma < 0) reject(new Error("Madaradex page could not be encoded."));
        else resolve(url.slice(comma + 1));
      };
      reader.onerror = () => reject(new Error("Madaradex page could not be read."));
      reader.readAsDataURL(blob);
    });

  const wait = (ms: number) => new Promise<void>((resolve) => scope.setTimeout(resolve, ms));

  const download = async (index: number): Promise<string> => {
    const page = state.pages[index];
    if (!page) throw new Error(`Madaradex granted no page ${index + 1}.`);
    for (let attempt = 0; ; attempt++) {
      const timestamp = String(
        Math.floor(state.serverTime + (Date.now() - state.wallStart) / 1000),
      );
      const nonce = Array.from(scope.crypto.getRandomValues(new Uint8Array(12)), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const signature = await sign(
        state.signKey,
        ["reader-image-v1", state.id, timestamp, nonce, page.path].join("|"),
      );
      const response = await scope.fetch(page.path, {
        method: "GET",
        mode: "same-origin",
        credentials: "same-origin",
        referrerPolicy: "same-origin",
        redirect: "error",
        cache: "no-store",
        headers: {
          "X-MDX-Reader-Grant": state.grant,
          "X-MDX-Reader-Proof": [timestamp, nonce, page.ticket, signature].join("."),
        },
      });
      if (response.status === 429 && attempt < 3) {
        const seconds = Math.max(1, Math.min(60, Number(response.headers.get("Retry-After")) || 2));
        await wait(seconds * 1000);
        continue;
      }
      const type = response.headers.get("Content-Type") ?? "";
      if (
        !response.ok ||
        response.headers.get("X-MDX-Image-Scheme") !== String(state.scheme) ||
        !/^image\/(?:avif|gif|jpeg|png|webp)$/.test(type)
      ) {
        throw new Error(`Madaradex refused page ${index + 1} (HTTP ${response.status} ${type}).`);
      }
      const blob = await response.blob();
      if (blob.size === 0) throw new Error(`Madaradex served page ${index + 1} empty.`);
      return toBase64(blob);
    }
  };

  // Every page is queued now, a few at a time as the site's own reader does, so the bytes
  // are already arriving while the source asks for them one by one.
  let next = 0;
  const settle: ((value: string | PromiseLike<string>) => void)[] = [];
  const fail: ((reason: Error) => void)[] = [];
  for (let index = 0; index < pages.length; index++) {
    state.results.push(
      new Promise<string>((resolve, reject) => {
        settle.push(resolve);
        fail.push(reject);
      }),
    );
    state.results[index]?.catch(() => undefined);
  }
  const worker = async () => {
    while (next < pages.length) {
      const index = next++;
      try {
        settle[index]?.(await download(index));
      } catch (error) {
        fail[index]?.(error instanceof Error ? error : new Error(String(error)));
      }
    }
  };
  for (let lane = 0; lane < Math.max(1, settings.parallel); lane++) void worker();

  scope.__mdxReader = state;
  return { pages: pages.length };
}

/** Hands back one page of the session `openReader` started, as base64. */
function readerPage(index: number): Promise<string> {
  const scope = globalThis as unknown as PageScope;
  const state = scope.__mdxReader;
  const result = state?.results[index];
  if (!result) {
    return Promise.reject(new Error(`Madaradex page ${index + 1} was never requested.`));
  }
  return result;
}

// -- helpers -----------------------------------------------------------------

/**
 * Everything an error says about itself. What the bridge rejects with is not always an
 * `Error` — the app wraps a page exception in its own object — so the message, the name
 * and the string form are all read.
 */
function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`;
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    return [record.name, record.message, record.description, JSON.stringify(error), String(error)]
      .filter((part) => part !== undefined)
      .join(" ");
  }
  return String(error);
}

function safeJson<T>(raw: string): T | undefined {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#0?38;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'");
}
