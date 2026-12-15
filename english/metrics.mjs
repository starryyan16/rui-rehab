import { readFile } from 'node:fs/promises';

// Keep the English calculations and forms independent of the institutional server.
export async function reportAssets() {
  const [js, css] = await Promise.all(['metrics-view.js','metrics.css']
    .map(name => readFile(new URL(name, import.meta.url), 'utf8')));
  if (!js.includes('data-action="reports-edit"') || /\p{Script=Han}/u.test(js + css)) {
    throw Error('Incomplete English report build');
  }
  return { js, css };
}
