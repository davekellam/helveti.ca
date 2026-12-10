import rss from '@astrojs/rss'
import type { APIContext } from 'astro'
import { excerpt, posts, postUrl, SITE } from '../lib/content'
import { markdownToHtml } from '../lib/markdown'

export function GET(context: APIContext) {
  // Feed readers do not resolve root-relative image URLs, so make them absolute.
  const absolute = (html: string) => html.replace(/(src|href)="\/(?!\/)/g, `$1="${SITE.url}/`)

  return rss({
    title: SITE.name,
    description: SITE.description,
    site: context.site ?? SITE.url,
    trailingSlash: false,
    customData: '<language>en</language>',
    items: posts.map((post) => ({
      title: post.title,
      pubDate: new Date(post.publishedAt),
      description: excerpt(post, 320),
      link: postUrl(post.path),
      content: absolute(markdownToHtml(post.content.text, post.title)),
      categories: post.tags,
    })),
  })
}
