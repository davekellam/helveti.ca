# Helveti.ca

The Helveti.ca archive: icons, letterforms and Helvetica ephemera, originally a
Tumblr from 2010–2015, now a static site published on the [AT
Protocol](https://atproto.com) as a [Standard.site](https://standard.site)
publication.

- **Rendering:** [Astro](https://astro.build) 7, static output.
- **Content:** `site.standard.document` records read from the PDS at build time.
- **Hosting:** Cloudflare Pages.
- **Canonical URL:** <https://helveti.ca> (`www` redirects to the apex).

## Commands

```sh
pnpm install
pnpm dev        # local dev server
pnpm sync       # refresh content.json and public/media from the PDS
pnpm build      # sync, then build to dist/
pnpm preview    # serve dist/ locally
```

Node 22.23.4 or newer is required (`.nvmrc` pins 24).

## Where the content lives

Every post is a `site.standard.document` record on the AT Protocol:

```
at://did:plc:kmzzlt5ohimetvnfima6dwx4/site.standard.document/<rkey>
```

The publication record is:

```
at://did:plc:kmzzlt5ohimetvnfima6dwx4/site.standard.publication/3n4dcjrhnxk26
```

Each record's `path` is the post's canonical URL, e.g.
`/posts/post/35348588632`.

The site does not query the PDS at request time. `scripts/sync-content.mjs`
snapshots the publication and all of its documents into
`src/data/content.json`, and copies any images they reference into
`public/media/` so pages are self-contained. `pnpm build` runs the sync first;
if the PDS is unreachable it keeps the committed snapshot and continues.

Images are content-addressed by CID (PDS blobs) or SHA-256 (external URLs) and
served with a one-year immutable cache header.

### Environment variables

| Variable          | Default                                                      |
| ----------------- | ------------------------------------------------------------ |
| `PDS_URL`         | `https://woodtuft.us-west.host.bsky.network`                 |
| `PUBLICATION_URI` | `at://did:plc:…/site.standard.publication/3n4dcjrhnxk26`      |

## Standard.site verification

- `/.well-known/site.standard.publication` returns the publication AT-URI.
- Every post page includes `<link rel="site.standard.document" href="at://…">`
  for its record.
- Every page includes the publication discovery hint,
  `<link rel="site.standard.publication" href="at://…">`.

## Archive and redirects

The Tumblr archive was imported with [rock-tumbl](https://github.com/ewanc26/pkgs/tree/main/packages/rock-tumbl).
Old Tumblr paths are redirected at the edge via `public/_redirects`:

- `/post/:id` → `/posts/post/:id`
- `/tagged/:tag` → `/tags/:tag`

## Deploying

Cloudflare Pages serves `dist/` as-is. Either connect the repository in the
Cloudflare dashboard (build command `pnpm build`, output directory `dist`) or
deploy manually:

```sh
pnpm build
wrangler pages deploy dist --project-name helveti-ca
```

Keep `_redirects` and `_headers` in `public/`; Astro copies them to `dist/`.

### www

Both `helveti.ca` and `www.helveti.ca` should point at the Pages project, with a
Cloudflare Redirect Rule sending `www` to the apex:

- When hostname equals `www.helveti.ca`
- Dynamic redirect, expression `concat("https://helveti.ca", http.request.uri.path)`
- Status 301
