import { readFile, writeFile } from 'node:fs/promises';

const source = new URL('../docs/buying-playbooks/bank-fishing.md', import.meta.url);
const output = new URL('../worker/domain/bank-playbook.mjs', import.meta.url);
const markdown = (await readFile(source, 'utf8')).replaceAll('\r\n', '\n').trimEnd();
const title = /^# (.+)\n/.exec(markdown)?.[1];
if (!title) throw new Error('Bank fishing playbook must start with a Markdown title.');

const literal = markdown.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
await writeFile(output, [
  '// Generated from docs/buying-playbooks/bank-fishing.md by scripts/build-bank-playbook.mjs.',
  'export const bankPlaybook = Object.freeze({',
  "  key: 'bank-fishing.md',",
  `  title: ${JSON.stringify(title)},`,
  '  markdown: `' + literal + '`,',
  '});',
  '',
].join('\n'));
