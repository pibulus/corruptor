import { checkPerimeter } from "$lib/server/perimeter.js";

// Content-Security-Policy for Corruptor.
//
// Added 2026-07-31. Corruptor was serving no document-level CSP at all —
// verified against the live corruptor.app, which returned HSTS and nosniff
// but no Content-Security-Policy header.
//
// - script-src keeps 'unsafe-inline' because SvelteKit injects an inline
//   hydration bootstrap; tighten to nonces only if we move to kit.csp.
//   It ALSO needs 'wasm-unsafe-eval', and that one is not optional: audio
//   corruption runs on ffmpeg.wasm (@ffmpeg/ffmpeg 0.12). Verified by
//   removing the directive and re-loading — WebAssembly.instantiate is then
//   refused outright ("violates the following Content Security Policy"), so
//   dropping an audio file would fail. Same trap that left ZipList's offline
//   Whisper dead behind a connect-src-only fix: the fetch succeeds, then
//   instantiation dies.
//   Deliberately NOT adding blob: to script-src. TalkType needs it there for
//   onnxruntime's JSPI loader, but ffmpeg's module worker is already covered
//   by worker-src — tested, the blob worker constructs fine without it. No
//   reason to widen script-src for a mechanism this app doesn't use.
// - img-src/media-src allow data: and blob: because that IS the app: files
//   are read locally, mangled, and re-rendered through canvas and object
//   URLs. Without blob: here the corrupted output simply doesn't display.
// - script-src/connect-src also allow hits.madebypablo.app: the visit
//   beacon in app.html loads from there and pings back via sendBeacon/fetch
//   (sendBeacon is governed by connect-src). Same pattern as talktype/ziplist.
// - connect-src is otherwise 'self': the ffmpeg core and .wasm are deliberately
//   served same-origin from /ffmpeg (copied in by the prebuild script), not
//   from a CDN. The github.com and ko-fi.com URLs in the About modal are
//   outbound links, not fetched subresources, so they need no allowance
//   here — a link is a navigation, not a connection.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://hits.madebypablo.app",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://hits.madebypablo.app",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

/**
 * Apply baseline security headers to a response. Shared so that both the normal
 * resolve() chain and out-of-chain error responses get the same protection.
 * @param {Response} response
 */
function applySecurityHeaders(response) {
  // Don't clobber a stricter policy a route set for itself.
  if (!response.headers.has("Content-Security-Policy")) {
    response.headers.set("Content-Security-Policy", CSP);
  }
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Permissions-Policy",
    "microphone=(), camera=(), geolocation=(), payment=()",
  );
}

/** @type {import('@sveltejs/kit').Handle} */
export async function handle({ event, resolve }) {
  const blocked = checkPerimeter(event, applySecurityHeaders);
  if (blocked) return blocked;

  const response = await resolve(event);

  applySecurityHeaders(response);

  const pathname = event.url.pathname;
  if (pathname === "/version.json" || pathname.startsWith("/api/")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

/** @type {import('@sveltejs/kit').HandleServerError} */
export function handleError({ error, event }) {
  const details =
    error instanceof Error
      ? `${error.name}: ${error.message}\n${error.stack ?? ""}`
      : String(error);

  process.stderr.write(
    `Server-side error on ${event.url.pathname}\n${details}\n`,
  );

  return {
    message: "Internal Server Error",
  };
}
