// The theme's header marks the site name as an H1 on every page. Category and topic pages already
// have their own H1, so there the site name is plain text. Run before `./nodebb build`.
const fs = require('fs');

const file = '/usr/src/app/node_modules/nodebb-theme-harmony/templates/partials/header/brand.tpl';
const heading = '<h1 class="fs-6 fw-bold text-body mb-0">{config.siteTitle}</h1>';
const plain = heading.replace('<h1 ', '<span ').replace('</h1>', '</span>');

const source = fs.readFileSync(file, 'utf8');
if (!source.includes(plain)) {
  if (!source.includes(heading)) throw new Error(`site title heading not found in ${file}`);
  fs.writeFileSync(file, source.replace(heading, () => `{{{ if (template.category || template.topic) }}}${plain}{{{ else }}}${heading}{{{ end }}}`));
}
