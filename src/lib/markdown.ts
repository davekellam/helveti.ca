import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

marked.setOptions({ gfm: true })

/**
 * The Tumblr HTML→Markdown conversion indented continuation lines by up to 100
 * spaces, which a Markdown parser reads as a code block. There are no fenced
 * blocks, nested lists or other indentation-sensitive constructs in the archive,
 * so stripping leading whitespace on every line is safe.
 *
 * Two posts also open with an H1 that repeats the record title; drop it so the
 * rendered page does not show the title twice.
 */
export function normaliseMarkdown(markdown: string, title: string): string {
  let text = markdown.replace(/\r\n?/g, '\n')

  const heading = /^\s*#\s+(.+?)\s*(?:\n|$)/.exec(text)
  if (heading && heading[1].trim().toLowerCase() === title.trim().toLowerCase()) {
    text = text.slice(heading[0].length)
  }

  return text
    .replace(/^[ \t]+/gm, '')
    .replace(/(?<!!)\[\]\([^)]*\)/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const sanitizeOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    'a',
    'p',
    'em',
    'strong',
    'blockquote',
    'img',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'ul',
    'ol',
    'li',
    'br',
    'hr',
    'code',
    'pre',
    'del',
    'sup',
    'sub',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'rel', 'target'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
  },
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? ''
      const external = /^https?:/i.test(href) && !/^https?:\/\/helveti\.ca\b/i.test(href)
      return {
        tagName,
        attribs: external
          ? { ...attribs, rel: 'noopener noreferrer', target: '_blank' }
          : attribs,
      }
    },
    img: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, loading: 'lazy', decoding: 'async' },
    }),
  },
}

export function markdownToHtml(markdown: string, title: string): string {
  const normalised = normaliseMarkdown(markdown, title)
  const html = marked.parse(normalised, { async: false })
  return sanitizeHtml(html, sanitizeOptions)
}
