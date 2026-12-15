import { readFile } from 'node:fs/promises';

export async function directoryScript() {
  const script = await readFile(new URL('directory.js',import.meta.url),'utf8');
  if (!script.includes('const directoryRegistration = ') || /\p{Script=Han}/u.test(script)) {
    throw Error('Incomplete English registration build');
  }
  return script;
}
