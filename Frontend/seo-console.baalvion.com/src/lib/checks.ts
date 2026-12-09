export type Category = 'Technical' | 'Content' | 'Links' | 'Images' | 'Addresses' | 'Social and schema';
export const CATEGORIES: Category[] = ['Technical', 'Content', 'Links', 'Images', 'Addresses', 'Social and schema'];

export function categoryOf(id: string): Category {
  if (id === 'link-ideas') return 'Links';
  if (/image/.test(id)) return 'Images';
  if (/open-graph|og-|jsonld/.test(id)) return 'Social and schema';
  if (/^url-/.test(id)) return 'Addresses';
  if (/link|orphan|anchor|mixed-content/.test(id)) return 'Links';
  if (/title|description|h1|heading|content|placeholder|duplicate-meta/.test(id)) return 'Content';
  return 'Technical';
}

const FIX: Record<string, string> = {
  'link-ideas': 'Add a link from each suggested page to the page it mentions. The Link ideas tab lists them.',
  'content-needs-scripts': 'Send the main text in the page itself, for example by rendering it on the server.',
  'og-url-differs-from-canonical': 'Make og:url the same address as the canonical link.',
  'nofollow': 'Remove nofollow from the page-level robots tag unless you really want no link on the page followed.',
  'meta-refresh-redirect': 'Replace the meta refresh with a permanent (301) redirect set on the server.',
  'hreflang-missing-self': 'Add an hreflang link on this page that points to itself, next to the other language versions.',
  'missing-doctype': 'Put <!doctype html> on the very first line of the page.',
  'missing-charset': 'Add <meta charset="utf-8"> near the top of the head.',
  'charset-mismatch': 'Make the server header and the meta tag name the same encoding, normally UTF-8.',
  'uses-frames': 'Put the content on the page itself instead of inside frames.',
  'deprecated-html-tags': 'Replace obsolete tags with normal HTML and style them with CSS.',
  'url-too-long': 'Use a shorter address for new pages. If you change this one, redirect the old address.',
  'url-has-parameters': 'Link to the clean address and point the canonical at it.',
  'url-uppercase': 'Use lowercase addresses. If you change this one, redirect the old address.',
  'url-underscores': 'Use hyphens between words in new addresses. If you change this one, redirect the old address.',
  'url-non-ascii': 'Make sure links to this page use the encoded form of the address.',
  'url-double-slash': 'Remove the double slash from links and redirect to the single-slash address.',
  'html-over-2mb': 'Reduce the page: move large inline data and scripts into separate files, or split the page.',
  'deep-dom': 'Simplify the page layout so elements are nested less deeply. A developer or theme change is usually needed.',
  'wide-dom-node': 'Group or load less of the repeated items, for example by splitting a long list into pages.',
  'title-not-reflected-in-content': 'Make the title and the page text talk about the same thing, in the same words readers use.',
  'description-not-reflected-in-content': 'Rewrite the description so it summarises what is actually on the page.',
  'ai-directive-text': 'Find the hidden text and remove it. If nobody on your team added it, check whether the site has been tampered with.',
  'robots-blocks-search': 'In robots.txt, remove the Disallow rule that applies to this search engine.',
  'robots-blocks-ai-search': 'If you want to appear in this AI search, allow its crawler in robots.txt. It is separate from the training crawlers, which you may keep blocked.',
  'missing-title': 'Add a unique <title> that says what the page is about.',
  'title-too-long': 'Shorten the title so the important words come first and it is not cut off.',
  'title-too-short': 'Make the title more descriptive: the topic, and what the reader gets.',
  'missing-meta-description': 'Add a short summary of the page in a meta description.',
  'meta-description-too-long': 'Shorten the meta description to one or two sentences.',
  'duplicate-title': 'Give each of these pages its own title.',
  'duplicate-description': 'Write a separate description for each of these pages.',
  'duplicate-meta-tags': 'Keep one of each tag in the page head.',
  'missing-h1': 'Add one main heading that matches the page topic.',
  'multiple-h1': 'Keep one main heading and demote the others.',
  'heading-level-skip': 'Use heading levels in order, without skipping from H2 to H4.',
  'missing-canonical': 'Add a canonical link pointing at the preferred address of the page.',
  'canonical-points-elsewhere': 'Check this is intended. If not, point the canonical at this page.',
  noindex: 'Remove noindex if this page should appear in search results.',
  'noindex-header': 'Remove the X-Robots-Tag header if this page should appear in search results.',
  'images-missing-alt': 'Describe each meaningful image in its alt text. Leave it empty for decoration.',
  'images-missing-dimensions': 'Set width and height on images so the page does not jump while loading.',
  'first-image-lazy-loaded': 'Load the first image immediately and lazy load only those further down.',
  'thin-content': 'Check the page fully answers the visitor. Add substance, merge it, or remove it.',
  'broken-internal-link': 'Update or remove the link, or restore the page it points to.',
  'page-error': 'Restore the page, or redirect it and remove links to it.',
  'orphan-page': 'Link to this page from a related page, or drop it from the sitemap.',
  'missing-open-graph': 'Add og:title and og:image so shared links show a preview.',
  'missing-og-image': 'Add an og:image.',
  'invalid-jsonld': 'Fix the JSON syntax and test it with Google’s Rich Results Test.',
  'links-without-text': 'Give each link visible text or an accessible label.',
  'generic-anchor-text': 'Replace “click here” with words that describe the destination.',
  'links-to-http': 'Change these links to https.',
  'mixed-content': 'Load every resource over https.',
  'missing-lang': 'Set the lang attribute on the html element.',
  'missing-viewport': 'Add a viewport meta tag so the page fits phones.',
  'placeholder-text': 'Replace the placeholder text with real content.',
};

export const howToFix = (id: string) => FIX[id] ?? null;
