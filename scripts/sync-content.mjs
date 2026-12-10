#!/usr/bin/env node
/**
 * Snapshot the publication and its documents from the PDS into
 * src/data/content.json, and mirror the images they embed into public/media.
 *
 * The site is static, so the build reads a committed snapshot rather than
 * hitting the PDS on every page. Running this before a build picks up new
 * posts from standard.horse; if the PDS is unreachable the existing snapshot
 * and mirrored images are kept, so a deploy never depends on the network.
 */
import { createHash } from 'node:crypto'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PDS = process.env.PDS_URL ?? 'https://woodtuft.us-west.host.bsky.network'
const PUBLICATION_URI =
  process.env.PUBLICATION_URI ??
  'at://did:plc:kmzzlt5ohimetvnfima6dwx4/site.standard.publication/3n4dcjrhnxk26'

const DID = PUBLICATION_URI.split('/')[2]
const OUT = fileURLToPath(new URL('../src/data/content.json', import.meta.url))
const MEDIA_DIR = fileURLToPath(new URL('../public/media', import.meta.url))

const IMAGE_RE = /!\[[^\]]*\]\((https?:\/\/[^)\s]+)/g
const EXTENSION_BY_TYPE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
}
const MAX_IMAGE_BYTES = 15 * 1024 * 1024

const log = (...args) => console.log('[sync]', ...args)

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function getJson(url, attempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      })
      if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`)
      return await response.json()
    } catch (error) {
      lastError = error
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
    }
  }
  throw lastError
}

async function listDocuments() {
  const records = []
  let cursor
  do {
    const url = new URL('/xrpc/com.atproto.repo.listRecords', PDS)
    url.searchParams.set('repo', DID)
    url.searchParams.set('collection', 'site.standard.document')
    url.searchParams.set('limit', '100')
    if (cursor) url.searchParams.set('cursor', cursor)
    const page = await getJson(url)
    records.push(...(page.records ?? []))
    cursor = page.cursor
  } while (cursor)
  return records
}

function normalise(record) {
  const value = record.value ?? {}
  const cid = value.coverImage?.ref?.$link
  return {
    uri: record.uri,
    path: value.path,
    title: value.title,
    description: value.description ?? '',
    publishedAt: value.publishedAt,
    tags: value.tags ?? [],
    textContent: value.textContent ?? '',
    content: {
      $type: value.content?.$type,
      text: value.content?.text ?? '',
    },
    ...(cid
      ? {
          coverImage: {
            url: `${PDS}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(DID)}&cid=${encodeURIComponent(cid)}`,
            mimeType: value.coverImage.mimeType,
            size: value.coverImage.size,
          },
        }
      : {}),
  }
}

const EXTENSIONS = /^(jpe?g|png|gif|webp|avif|svg)$/

function filenameFor(url) {
  const parsed = new URL(url)
  const isBlob = parsed.pathname.endsWith('/com.atproto.sync.getBlob')
  const base = isBlob
    ? parsed.searchParams.get('cid')
    : createHash('sha256').update(url).digest('hex').slice(0, 20)
  if (!base) return null
  const ext = extname(parsed.pathname).slice(1).toLowerCase()
  return { base, ext: EXTENSIONS.test(ext) ? ext : '' }
}

/**
 * Download an image once and return its public path. The previous run's map is
 * used when the file is already present, so repeat builds make no image
 * requests. Returns null when the image cannot be mirrored; the caller then
 * leaves the original URL in place.
 */
async function mirrorImage(url, previous) {
  const known = previous[url]
  if (known && (await exists(join(MEDIA_DIR, known.replace('/media/', ''))))) return known

  const name = filenameFor(url)
  if (!name) return null

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim()
    const ext = EXTENSION_BY_TYPE[type] ?? name.ext
    if (!ext) throw new Error(`unsupported content type ${type || '(none)'}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error(`image is ${bytes.byteLength} bytes`)

    const file = `${name.base}.${ext}`
    await mkdir(MEDIA_DIR, { recursive: true })
    await writeFile(join(MEDIA_DIR, file), bytes)
    return `/media/${file}`
  } catch (error) {
    log(`could not mirror ${url}: ${error.message}`)
    if (known && (await exists(join(MEDIA_DIR, known.replace('/media/', ''))))) return known
    return null
  }
}

async function mirrorDocumentImages(documents, previous) {
  const images = {}
  let mirrored = 0
  let failed = 0

  for (const doc of documents) {
    const urls = new Set([...doc.content.text.matchAll(IMAGE_RE)].map((match) => match[1]))
    if (doc.coverImage) urls.add(doc.coverImage.url)

    for (const url of urls) {
      const local = await mirrorImage(url, previous)
      if (!local) {
        failed++
        continue
      }
      images[url] = local
      mirrored++
      doc.content.text = doc.content.text.split(url).join(local)
      if (doc.coverImage?.url === url) doc.coverImage.url = local
    }
  }

  log(`images: ${mirrored} mirrored${failed ? `, ${failed} left remote` : ''}`)
  return images
}

async function readPrevious() {
  try {
    return JSON.parse(await readFile(OUT, 'utf8'))
  } catch {
    return null
  }
}

async function main() {
  const previous = await readPrevious()

  const publication = await getJson(
    `${PDS}/xrpc/com.atproto.repo.getRecord?repo=${DID}&collection=site.standard.publication&rkey=${PUBLICATION_URI.split('/').pop()}`,
  )
  const documents = (await listDocuments())
    .filter((record) => record.value?.site === PUBLICATION_URI)
    .map(normalise)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))

  const images = await mirrorDocumentImages(documents, previous?.images ?? {})

  const snapshot = {
    fetchedAt: new Date().toISOString(),
    publication: {
      uri: publication.uri,
      url: publication.value.url,
      name: publication.value.name,
      description: publication.value.description ?? '',
    },
    documents,
    images,
  }

  await mkdir(dirname(OUT), { recursive: true })
  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  log(`${documents.length} documents written to ${OUT}`)
}

main().catch(async (error) => {
  const existing = await readPrevious()
  if (existing) {
    log(`could not reach the PDS (${error.message})`)
    log(
      `keeping the existing snapshot from ${existing.fetchedAt} (${existing.documents.length} documents)`,
    )
  } else {
    log(`could not reach the PDS and no snapshot exists: ${error.stack}`)
    process.exitCode = 1
  }
})
