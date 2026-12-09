import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'

const html = readFileSync(new URL('../view/kline.html', import.meta.url), 'utf8')
function fixture() {
  const dom = new JSDOM(html)
  const ctx = { document: dom.window.document, hostThemeOverride: null, userThemeOverride: null,
    refreshChartTheme() {}, syncThemeToggle() {}, hostTheme: () => 'dark' }
  const functions = html.slice(html.indexOf('function currentTheme()'), html.indexOf('async function setTheme('))
  const apply = runInNewContext(functions + '\napplyTheme', ctx)
  return { dom, ctx, apply }
}

test('host palette follows host mode and can be disabled and restored without remounting', () => {
  const {dom,ctx,apply} = fixture()
  try {
    apply()
    assert.equal(dom.window.document.documentElement.dataset.theme,'dark')
    assert.equal(dom.window.document.documentElement.dataset.themeSource,'host')
    ctx.userThemeOverride = 'light'; apply()
    assert.equal(dom.window.document.documentElement.dataset.theme,'light')
    assert.equal(dom.window.document.documentElement.dataset.themeSource,'explicit')
    ctx.userThemeOverride = null; apply()
    assert.equal(dom.window.document.documentElement.dataset.themeSource,'host')
    ctx.hostThemeOverride = 'light'; apply()
    assert.equal(dom.window.document.documentElement.dataset.themeSource,'explicit')
    assert.equal(dom.window.document.documentElement.dataset.theme,'light')
  } finally { dom.window.close() }
})

// This is the CSS actually shipped into the native host's shadow root.
test('generated theme selectors keep all host attributes inside :host()', () => {
  const generated = readFileSync(new URL('../src/client/generated-view.ts', import.meta.url),'utf8')
  const css = JSON.parse(generated.match(/const VIEW_STYLE = (.+)\n/)[1])
  assert.ok(css.includes(':host([data-theme="dark"][data-theme-source="host"])'))
  assert.ok(css.includes('--bg: var(--dsw-alias-bg-base,'))
  assert.doesNotMatch(css, /:host(?:\([^)]*\))?\[/)
})
