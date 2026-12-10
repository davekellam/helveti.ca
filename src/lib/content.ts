/**
 * Site-wide content helpers. Everything is read from the committed snapshot in
 * src/data/content.json, which scripts/sync-content.mjs refreshes before a build.
 */
import raw from '../data/content.json'

export interface CoverImage {
  url: string
  mimeType: string
  size: number
}

export interface Post {
  uri: string
  path: string
  title: string
  description: string
  publishedAt: string
  tags: string[]
  textContent: string
  content: {
    $type: string
    text: string
  }
  coverImage?: CoverImage
}

interface Snapshot {
  fetchedAt: string
  publication: {
    uri: string
    url: string
    name: string
    description: string
  }
  documents: Post[]
}

const snapshot = raw as unknown as Snapshot

export const publication = snapshot.publication
export const lastSync = snapshot.fetchedAt

export const SITE = {
  url: 'https://helveti.ca',
  name: publication.name || 'Helveti.ca',
  description: publication.description || 'Icons, letterforms and Helvetica ephemera.',
  publicationUri: publication.uri,
} as const

/** Newest first. */
export const posts: Post[] = [...snapshot.documents].sort((a, b) =>
  b.publishedAt.localeCompare(a.publishedAt),
)

export function postHref(path: string): string {
  return path
}

export function postUrl(path: string): string {
  return new URL(path, SITE.url).href
}

export function tagSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export interface Tag {
  name: string
  slug: string
  count: number
}

function buildTags(): Tag[] {
  const bySlug = new Map<string, Tag>()
  for (const post of posts) {
    for (const name of post.tags) {
      const slug = tagSlug(name)
      if (!slug) continue
      const existing = bySlug.get(slug)
      if (existing) existing.count++
      else bySlug.set(slug, { name, slug, count: 1 })
    }
  }
  return [...bySlug.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export const tags: Tag[] = buildTags()

export function tagHref(slug: string): string {
  return `/tags/${slug}`
}

export function findTag(slug: string): Tag | undefined {
  return tags.find((tag) => tag.slug === slug)
}

export function postsForTag(slug: string): Post[] {
  return posts.filter((post) => post.tags.some((name) => tagSlug(name) === slug))
}

/** Plain-text summary, trimmed on a word boundary. */
export function excerpt(post: Post, length = 180): string {
  const text = (post.description || post.textContent || '').replace(/\s+/g, ' ').trim()
  if (text.length <= length) return text
  const cut = text.slice(0, length)
  const space = cut.lastIndexOf(' ')
  return `${cut.slice(0, space > 60 ? space : length).trimEnd()}…`
}

/** The first image in a post, used for social cards. Always absolute. */
export function firstImage(post: Post): string | undefined {
  const candidate = post.coverImage?.url ?? /!\[[^\]]*\]\(([^)\s]+)/.exec(post.content.text)?.[1]
  return candidate ? new URL(candidate, SITE.url).href : undefined
}
