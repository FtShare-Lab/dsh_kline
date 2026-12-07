import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import createDOMPurify from 'dompurify'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const root = dirname(require.resolve('dsh-better-sidebar'))
const payloads = [
  // GHSA-hrxw-jjj6-2g2j / GHSA-qm7q-q8h9-jg8q: fragments merge
  // when nested forms disappear during the consumer's second parse.
  '<form><div>{</form><form>{kline_probe}</form>}',
  // The older string scrub could leave orphaned end tags that disappear.
  '<b><i>}<x></x>}{</i>{kline_probe}</b>}',
]

const sanitizers = [['resolved dependency', async window => createDOMPurify(window)]]
for (const name of ['client-editor', 'client-mermaid']) {
  sanitizers.push([name, async window => {
    const source = await readFile(join(root, `${name}.js`), 'utf8')
    assert.doesNotMatch(source, /DOMPurify 3\.4\.|DOMPurify\.version = ["']3\.4\./)
    const start = source.indexOf('//#region dsh-kline security patch: DOMPurify 3.5.1')
    assert.ok(start >= 0, 'The pnpm embedded-sanitizer patch must be installed')
    const end = source.indexOf('//#endregion', start)
    assert.ok(end > start)
    const region = source.slice(start, end)
    // Match the lazy initializer used by the actual Mermaid bundle.
    const __esmMin = initializer => {
      let initialized = false
      return () => { if (!initialized) { initialized = true; initializer() } }
    }
    return runInNewContext(`${region}\n${name === 'client-mermaid' ? 'init_purify_es();' : ''}\npurify`,
      { window, __esmMin }, { timeout: 5_000 })
  }])
}

for (const [name, load] of sanitizers) {
  test(`${name}: template fragments remain safe after reparsing`, async () => {
    const dom = new JSDOM('')
    try {
      const purify = await load(dom.window)
      assert.equal(purify.version, '3.5.1')
      assert.equal(purify.isSupported, true)
      for (const payload of payloads) {
        const container = dom.window.document.createElement('div')
        let html = purify.sanitize(payload, { SAFE_FOR_TEMPLATES: true })
        for (let iteration = 0; iteration < 3; iteration++) {
          container.innerHTML = html
          assert.doesNotMatch(container.textContent, /\{\{[\s\S]*?\}\}/,
            `Template expression reassembled after parse ${iteration + 1}`)
          html = container.innerHTML
        }
      }
      assert.equal(purify.sanitize('<p>Hello <strong>K-Line</strong></p>'),
        '<p>Hello <strong>K-Line</strong></p>')
      const dirty = '<img src=x onerror="kline_probe()"><script>kline_probe()</script>'
      assert.doesNotMatch(purify.sanitize(dirty), /onerror|<script/i)
      const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g><text>行情</text></g></svg>'
      assert.match(purify.sanitize(svg), /<text>行情<\/text>/)
    } finally {
      dom.window.close()
    }
  })
}
