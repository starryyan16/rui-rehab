import { readFile } from 'node:fs/promises';

const source = name => readFile(new URL('../upstream/admin/' + (name === 'index.html' ? 'admin.html' : name), import.meta.url), 'utf8');
const scriptTag = /<script defer src="([\w-]+\.js)"><\/script>\s*/g;

function insert(html, marker, value) {
  if (html.split(marker).length !== 2) throw new Error('Expected one marker: ' + marker);
  return html.replace(marker, () => value);
}

// Both offline builds follow the browser entry point, including script order.
export async function bundle({ translate = (_name, text) => text, extraStyle = '' } = {}) {
  const index = await source('index.html');
  const scripts = Array.from(index.matchAll(scriptTag), match => match[1]);
  if (!scripts.length || new Set(scripts).size !== scripts.length) throw new Error('Invalid script list');
  const [css, ...files] = await Promise.all(['style.css', ...scripts].map(source));
  const style = css + extraStyle;
  const code = files.map((text, i) => translate(scripts[i], text)).join('\n');
  if (/<\/script/i.test(code) || /<\/style/i.test(style)) throw new Error('Unsafe inline content');
  const page = translate('index.html', index.replace(scriptTag, ''));
  if (/<script\b/i.test(page)) throw new Error('Unbundled script in index.html');
  const styled = insert(page, '<link rel="stylesheet" href="style.css">', '<style>\n' + style + '\n</style>');
  return insert(styled, '</body>', '<script>\n' + code + '\n</script>\n</body>');
}
