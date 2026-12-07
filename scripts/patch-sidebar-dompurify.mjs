// Regenerate the pnpm patch from an unmodified dsh-better-sidebar@0.19.1
// extracted with `pnpm patch --ignore-existing --edit-dir <directory>`.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const directory = resolve(process.argv[2] || '')
assert.ok(process.argv[2], 'Supply the extracted sidebar package directory')
const sidebar = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'))
assert.equal(sidebar.version, '0.19.1')
const sanitizerPath = require.resolve('dompurify')
const metadata = JSON.parse(await readFile(join(dirname(sanitizerPath), '..', 'package.json'), 'utf8'))
assert.equal(metadata.version, '3.5.1')
const upstream = await readFile(join(dirname(sanitizerPath), 'purify.es.mjs'), 'utf8')
const exportPattern = /export\s*\{\s*(purify(?:_default)?) as default\s*\};?/
assert.ok(exportPattern.test(upstream), 'Unexpected upstream DOMPurify export')
// Keep the upstream source and license intact; only replace its ESM export
// with a return inside a private scope, avoiding other bundled identifiers.
const body = upstream.replace(exportPattern, 'return $1;')
  .replace(/^\/\/# sourceMappingURL=.*$/m, '')
for (const name of ['client-editor', 'client-mermaid']) {
  const path = join(directory, 'lib', `${name}.js`)
  const original = await readFile(path, 'utf8')
  const marker = '\t//#region node_modules/.pnpm/dompurify@3.4.14/node_modules/dompurify/dist/purify.es.mjs'
  const start = original.indexOf(marker)
  const end = original.indexOf('\t//#endregion', start)
  assert.ok(start >= 0 && end > start, `Missing expected sanitizer region in ${name}`)
  assert.equal(original.indexOf(marker, start + marker.length), -1)
  const factory = `(() => {\n${body}\n})()`
  const initialization = name === 'client-editor' ? `var purify = ${factory};`
    : `var purify;\nvar init_purify_es = __esmMin(() => { purify = ${factory}; });`
  const replacement = `\t//#region dsh-kline security patch: DOMPurify 3.5.1\n${initialization}\n`
  await writeFile(path, original.slice(0, start) + replacement + original.slice(end))
}
console.log('Replaced both embedded sanitizers with upstream DOMPurify 3.5.1')
