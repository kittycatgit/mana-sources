import { Body, type HttpClient, type HttpRequest } from "@mana-app/types";
import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";

import { JSON_ACCEPT, acceptStatus } from "./client.ts";
import {
  ACCESS_PATH,
  ACCESS_SCHEME,
  BASE_URL,
  CHALLENGE_LABEL,
  GRANT_MARGIN_S,
  IMAGE_LABEL,
  IMAGE_PREFIX,
  READER_COOKIE_PREFIX,
} from "./model.ts";

/**
 * The site's `madaradex-core` image protection. A chapter page carries no image URLs, only a
 * `data-mdx-chapter-claim` shared by its pages; the reader turns that into a short-lived
 * grant through `/mdx-reader-access/` and then signs every page request with a key it
 * generated for the occasion:
 *
 *   1. POST `reader_step=challenge` with the claim and a P-256 public key → a challenge id
 *      (and a cookie bound to it).
 *   2. Sign `reader-document-challenge-v1|origin|claim|challenge`; when the server asks,
 *      obtain a Cloudflare Turnstile token whose `cData` is the SHA-256 of that signature.
 *   3. POST `reader_step=grant` with the signature and the token → the grant, the page
 *      paths with one ticket each, and the reader cookies.
 *   4. GET each page with `X-MDX-Reader-Grant` and `X-MDX-Reader-Proof` =
 *      `timestamp.nonce.ticket.sig(reader-image-v1|grantId|timestamp|nonce|path)`, the
 *      reader cookies, and same-origin fetch metadata.
 *
 * Turnstile is required on every grant whatever cookies the client already holds, so step 2
 * runs inside a WebView on the chapter page, where Cloudflare's widget can run. Everything
 * else is plain HTTP, which is why the token is the only thing the page is asked for.
 */

export type ReaderConfig = {
  siteKey: string;
  action: string;
  scheme: number;
};

type ChallengeReply = {
  success?: boolean;
  data?: { challenge?: string; turnstileRequired?: boolean };
};

type GrantReply = {
  success?: boolean;
  data?: {
    grant?: string;
    expiresAt?: number;
    serverTime?: number;
    scheme?: number;
    pages?: unknown;
    message?: string;
    code?: string;
    retryChallenge?: boolean;
  };
};

type Grant = {
  chapterUrl: string;
  claim: string;
  token: string;
  id: string;
  expiresAt: number;
  serverTime: number;
  wallStart: number;
  tickets: Map<string, string>;
  cookies: Map<string, string>;
  secretKey: Uint8Array;
};

export type ChapterAccess = {
  pages: readonly string[];
};

const SPKI_P256_PREFIX = hexBytes("3059301306072a8648ce3d020106082a8648ce3d030107034200");

export class ReaderAccess {
  private readonly grants = new Map<string, Grant>();
  private readonly pending = new Map<string, Promise<Grant>>();

  constructor(private readonly http: () => HttpClient) {}

  /** Opens a chapter: one grant per claim, shared by every page request that follows. */
  async open(chapterUrl: string, claim: string, config: ReaderConfig): Promise<ChapterAccess> {
    const grant = await this.grant(chapterUrl, claim, config);
    return { pages: [...grant.tickets.keys()].map((path) => `${BASE_URL}${path}`) };
  }

  /** Signs a page request, refreshing the grant behind it when it has run out. */
  async prepare(request: HttpRequest): Promise<HttpRequest> {
    const path = pathOf(request.url);
    if (!path.startsWith(IMAGE_PREFIX)) return request;

    const known = this.grantFor(path);
    if (!known) {
      throw new Error(
        "Madaradex pages are signed for one reading session; reopen the chapter to load them.",
      );
    }
    const grant = isLive(known) ? known : await this.renew(known);

    const ticket = grant.tickets.get(path) ?? "";
    const timestamp = String(Math.floor(serverNow(grant)));
    const nonce = randomHex(24);
    const signature = sign(
      grant.secretKey,
      [IMAGE_LABEL, grant.id, timestamp, nonce, path].join("|"),
    );

    request.headers.set("x-mdx-reader-grant", grant.token);
    request.headers.set("x-mdx-reader-proof", [timestamp, nonce, ticket, signature].join("."));
    request.headers.set("cookie", cookieLine(grant.cookies));
    request.headers.set("referer", grant.chapterUrl);
    for (const [name, value] of Object.entries(SAME_ORIGIN_FETCH)) request.headers.set(name, value);
    return request;
  }

  private grantFor(path: string): Grant | undefined {
    for (const grant of this.grants.values()) if (grant.tickets.has(path)) return grant;
    return undefined;
  }

  private async renew(stale: Grant): Promise<Grant> {
    const config = await this.readerConfig(stale.chapterUrl);
    return this.grant(stale.chapterUrl, config.claim, config);
  }

  private grant(chapterUrl: string, claim: string, config: ReaderConfig): Promise<Grant> {
    const live = this.grants.get(claim);
    if (live && isLive(live)) return Promise.resolve(live);

    let pending = this.pending.get(claim);
    if (!pending) {
      pending = this.negotiate(chapterUrl, claim, config).finally(() => {
        this.pending.delete(claim);
      });
      this.pending.set(claim, pending);
    }
    return pending;
  }

  private async negotiate(chapterUrl: string, claim: string, config: ReaderConfig): Promise<Grant> {
    if (config.scheme !== ACCESS_SCHEME) {
      throw new Error(
        `Madaradex changed its reader protection (scheme ${config.scheme}); this version of the source reads scheme ${ACCESS_SCHEME}.`,
      );
    }

    const secretKey = randomSecretKey();
    const publicKey = base64url(concat(SPKI_P256_PREFIX, p256.getPublicKey(secretKey, false)));
    const cookies = new Map<string, string>();

    const begin = await this.post(chapterUrl, cookies, {
      chapter_claim: claim,
      reader_public_key: publicKey,
      reader_step: "challenge",
      manual_verification: "0",
    });
    const opened = safeJson<ChallengeReply>(await begin.text());
    const challenge = opened?.data?.challenge ?? "";
    if (begin.status !== 202 || !/^[a-f0-9]{32}$/.test(challenge)) {
      throw new Error(`Madaradex did not open a reading session (HTTP ${begin.status}).`);
    }

    const signature = sign(secretKey, [CHALLENGE_LABEL, BASE_URL, claim, challenge].join("|"));
    const token =
      opened?.data?.turnstileRequired === false
        ? ""
        : await turnstileToken(chapterUrl, config, base64url(sha256(utf8(signature))));

    const finish = await this.post(chapterUrl, cookies, {
      chapter_claim: claim,
      reader_public_key: publicKey,
      reader_step: "grant",
      chapter_challenge: challenge,
      reader_signature: signature,
      "cf-turnstile-response": token,
    });
    const reply = safeJson<GrantReply>(await finish.text());
    const data = reply?.data;
    if (!finish.ok || !reply?.success || !data?.grant || !Array.isArray(data.pages)) {
      throw new Error(grantFailure(finish.status, data));
    }
    if (data.scheme !== ACCESS_SCHEME) {
      throw new Error(
        `Madaradex issued a grant for reader scheme ${data.scheme}, not ${ACCESS_SCHEME}.`,
      );
    }

    const tickets = new Map<string, string>();
    for (const entry of data.pages) {
      if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string") {
        continue;
      }
      if (entry[0].startsWith(IMAGE_PREFIX)) tickets.set(entry[0], entry[1]);
    }
    if (tickets.size === 0) throw new Error("Madaradex granted a chapter with no pages in it.");

    const grant: Grant = {
      chapterUrl,
      claim,
      token: data.grant,
      id: data.grant.split(".")[1] ?? "",
      expiresAt: Number(data.expiresAt),
      serverTime: Number(data.serverTime),
      wallStart: Date.now(),
      tickets,
      cookies,
      secretKey,
    };
    this.grants.set(claim, grant);
    return grant;
  }

  private async post(
    chapterUrl: string,
    cookies: Map<string, string>,
    fields: Record<string, string>,
  ) {
    const response = await this.http().post(`${BASE_URL}${ACCESS_PATH}`, Body.form(fields), {
      ...acceptStatus(202, 400, 403, 409, 429),
      headers: {
        accept: JSON_ACCEPT,
        origin: BASE_URL,
        referer: chapterUrl,
        ...SAME_ORIGIN_FETCH,
        ...(cookies.size === 0 ? {} : { cookie: cookieLine(cookies) }),
      },
    });
    absorbCookies(cookies, response.headers.get("set-cookie") ?? "");
    return response;
  }

  /** Re-reads a chapter page for its claim and widget settings when a grant has to be renewed. */
  private async readerConfig(chapterUrl: string): Promise<ReaderConfig & { claim: string }> {
    const html = await (await this.http().get(chapterUrl)).text();
    const parsed = readerConfigIn(html);
    if (!parsed) throw new Error(`Madaradex no longer publishes a reader claim at ${chapterUrl}.`);
    return parsed;
  }
}

/** The claim and widget settings a chapter page carries, or `undefined` when it carries none. */
export function readerConfigIn(html: string): (ReaderConfig & { claim: string }) | undefined {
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

// -- turnstile ---------------------------------------------------------------

/**
 * Asks Cloudflare for a Turnstile token inside the chapter page. The page's own
 * `mdxLoadTurnstile` is used when present and the widget script is injected otherwise; the
 * widget runs in its interaction-only appearance, which is what the site's reader does.
 */
async function turnstileToken(
  chapterUrl: string,
  config: ReaderConfig,
  context: string,
): Promise<string> {
  const page = await WebViewPage.create({ timeout: 90 });
  try {
    await page.goto(chapterUrl, { waitUntil: "load" });
    const token = await page.evaluate(solveTurnstile, config.siteKey, config.action, context);
    if (typeof token !== "string" || token === "") {
      throw new Error("Cloudflare did not issue a verification token for this chapter.");
    }
    return token;
  } finally {
    await page.close();
  }
}

/**
 * Runs inside the page, serialised as text: it can reach nothing in this module, so the
 * page globals it uses are typed here as the little of the DOM it touches.
 */
function solveTurnstile(siteKey: string, action: string, context: string): Promise<string> {
  type Turnstile = {
    render(host: PageElement, options: Record<string, unknown>): string;
    execute(id: string): void;
    remove(id: string): void;
  };
  type PageElement = {
    src: string;
    async: boolean;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    appendChild(child: PageElement): void;
    remove(): void;
  };
  type PageScope = {
    turnstile?: Turnstile;
    mdxLoadTurnstile?: () => Promise<Turnstile>;
    document: { head: PageElement; body: PageElement; createElement(tag: string): PageElement };
    setTimeout(callback: () => void, ms: number): number;
    clearTimeout(id: number): void;
  };
  const scope = globalThis as unknown as PageScope;

  const loadWidget = (): Promise<Turnstile> => {
    if (scope.turnstile && typeof scope.turnstile.render === "function") {
      return Promise.resolve(scope.turnstile);
    }
    if (typeof scope.mdxLoadTurnstile === "function") return scope.mdxLoadTurnstile();
    return new Promise((resolve, reject) => {
      const script = scope.document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => {
        if (scope.turnstile) resolve(scope.turnstile);
        else reject(new Error("Turnstile loaded without its API."));
      };
      script.onerror = () => reject(new Error("Turnstile could not be loaded."));
      scope.document.head.appendChild(script);
    });
  };

  return loadWidget().then(
    (api) =>
      new Promise<string>((resolve, reject) => {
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
        const timer = scope.setTimeout(() => finish(new Error("Turnstile timed out.")), 75_000);
        try {
          widgetId = api.render(host, {
            sitekey: siteKey,
            action,
            cData: context,
            execution: "execute",
            appearance: "interaction-only",
            theme: "dark",
            retry: "never",
            "refresh-expired": "never",
            callback: (token: string) => finish(undefined, token),
            "error-callback": () => {
              finish(new Error("Turnstile reported an error."));
              return true;
            },
            "expired-callback": () => finish(new Error("Turnstile expired.")),
            "timeout-callback": () => finish(new Error("Turnstile timed out.")),
          });
          api.execute(widgetId);
        } catch (error) {
          finish(error instanceof Error ? error : new Error(String(error)));
        }
      }),
  );
}

// -- grants ------------------------------------------------------------------

const SAME_ORIGIN_FETCH: Record<string, string> = {
  "sec-fetch-site": "same-origin",
  "sec-fetch-mode": "same-origin",
  "sec-fetch-dest": "empty",
};

function isLive(grant: Grant): boolean {
  return serverNow(grant) + GRANT_MARGIN_S < grant.expiresAt;
}

function serverNow(grant: Grant): number {
  return grant.serverTime + (Date.now() - grant.wallStart) / 1000;
}

function grantFailure(status: number, data: GrantReply["data"]): string {
  if (data?.code === "browser_required" || data?.code === "restricted") {
    return "Madaradex refuses to serve chapter images to this connection; open the chapter on the site once in the app's browser.";
  }
  if (status === 429)
    return "Madaradex is rate limiting reading sessions; wait a moment and reopen the chapter.";
  const message = data?.message ? ` ${data.message}` : "";
  return `Madaradex did not grant access to the chapter (HTTP ${status}).${message}`;
}

// -- cookies -----------------------------------------------------------------

/**
 * The handshake hands back `__Host-mdx_*` cookies in two steps — the challenge's own, then
 * the reader session, fingerprint and document cookies on the grant — and every page request
 * must carry them. The `set-cookie` header arrives as one string, so each cookie is picked
 * out by its prefix; one the server has cleared (`deleted`, `Max-Age=0`) is dropped.
 */
function absorbCookies(cookies: Map<string, string>, setCookie: string): void {
  const pattern = new RegExp(
    `(${escapeRegExp(READER_COOKIE_PREFIX)}[A-Za-z0-9_-]+)=([^;,\\s]*)`,
    "g",
  );
  for (const match of setCookie.matchAll(pattern)) {
    const name = match[1] ?? "";
    const value = match[2] ?? "";
    if (value === "" || value === "deleted") cookies.delete(name);
    else cookies.set(name, value);
  }
}

function cookieLine(cookies: Map<string, string>): string {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

// -- keys and signatures -----------------------------------------------------

/**
 * The runtime has no `crypto.getRandomValues`, and this key protects nothing: it exists so
 * the server can tie a grant to the client that asked for it, for the five minutes the grant
 * lives. `Math.random` is enough for that, and the curve's own check rejects the two values
 * it may not take.
 */
function randomSecretKey(): Uint8Array {
  for (;;) {
    const key = new Uint8Array(32);
    for (let i = 0; i < key.length; i++) key[i] = Math.floor(Math.random() * 256);
    if (p256.utils.isValidSecretKey(key)) return key;
  }
}

function sign(secretKey: Uint8Array, message: string): string {
  return base64url(p256.sign(utf8(message), secretKey, { format: "der" }));
}

function randomHex(length: number): string {
  let value = "";
  while (value.length < length) value += Math.floor(Math.random() * 16).toString(16);
  return value;
}

// -- bytes -------------------------------------------------------------------

function utf8(value: string): Uint8Array {
  const encoded = unescape(encodeURIComponent(value));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i);
  return bytes;
}

const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Unpadded base64url, written out because the runtime has no `btoa`. */
function base64url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += BASE64URL_ALPHABET[(triple >> 18) & 63] ?? "";
    out += BASE64URL_ALPHABET[(triple >> 12) & 63] ?? "";
    if (b !== undefined) out += BASE64URL_ALPHABET[(triple >> 6) & 63] ?? "";
    if (c !== undefined) out += BASE64URL_ALPHABET[triple & 63] ?? "";
  }
  return out;
}

function hexBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function concat(...parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function pathOf(url: string): string {
  const match = /^https?:\/\/[^/]+(\/[^?#]*)/.exec(url);
  return match?.[1] ?? "";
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
