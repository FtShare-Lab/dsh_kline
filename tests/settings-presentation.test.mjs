import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'

const html = readFileSync(new URL('../view/kline.html', import.meta.url), 'utf8')
const copy = html.slice(html.indexOf('const UI_COPY ='), html.indexOf('const COMPANY_LABELS ='))
const functions = html.slice(html.indexOf('function settingsText('), html.indexOf('function mountSettingsRail('))
function fixture(app = false, url = 'http://localhost/') {
  const dom = new JSDOM(html, {url})
  const {window} = dom
  if (app) window.__FT_KLINE_APP__ = {}
  const UI_COPY = runInNewContext(copy + '\nUI_COPY')
  const ctx = {window, document:window.document, UI_COPY, viewLanguage:'zh',
    escapeHtml:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
    ftshareWebsiteUrl:entry=>`https://ftai.chat/?utm_source=dsh_kline&utm_campaign=${app?'codex':'dsh'}&utm_content=${entry}`,
    refreshDataSourceStatus:()=>Promise.resolve(), monitorRuntimeEnvironment:()=>{},
  }
  ctx.t = key=>UI_COPY[ctx.viewLanguage][key] || key
  const api = runInNewContext(functions+'\n({renderSettingsPresentation,renderHelpPopover,showSettingsSection})',ctx)
  const translate = lang => {
    ctx.viewLanguage = lang
    window.document.querySelectorAll('[data-i18n]').forEach(node=>{node.textContent=ctx.t(node.dataset.i18n)})
    api.renderHelpPopover()
    api.renderSettingsPresentation()
  }
  return {dom,window,doc:window.document,api,ctx,translate}
}

test('Codex settings stay session-scoped through Chinese/English switching without changing an entered key',()=>{
  const f=fixture(true)
  try {
    const input=f.doc.getElementById('ftshareApiKeyInput')
    input.value='test-only-unsaved-input'
    for (const lang of ['zh','en','zh']) {
      f.translate(lang)
      assert.equal(input.value,'test-only-unsaved-input')
      assert.equal(f.doc.getElementById('ftsharePersistInput').closest('label').hidden,true)
      assert.equal(f.doc.getElementById('ftsharePersistInput').checked,false)
      assert.equal(f.doc.getElementById('runtimeMenuBtn').hidden,true)
      assert.equal(f.window.getComputedStyle(f.doc.getElementById('runtimeMenuBtn')).display,'none')
      assert.equal(f.window.getComputedStyle(f.doc.getElementById('ftsharePersistInput').closest('label')).display,'none')
      assert.equal(f.doc.getElementById('settingsCodexHost').getAttribute('aria-current'),'true')
      const setup=f.doc.querySelector('[data-settings-copy="ftshareConnectSteps"]').textContent
      assert.match(setup,lang==='zh'?/不写入磁盘/:/not written to disk/)
      assert.match(f.doc.getElementById('settingsSectionUpdates').textContent,/Codex/)
      assert.match(f.doc.getElementById('helpPopover').textContent,/CLI/)
      assert.doesNotMatch(f.doc.getElementById('settingsPopover').textContent,/\b(?:DSH|dsh)\b/)
      assert.match(f.doc.getElementById('settingsGuideLink').href,lang==='zh'?/guide\.md$/:/guide\.en\.md$/)
    }
  } finally {f.window.close()}
})

test('DeepSeek Harness settings preserve persistence controls and always use the full host name',()=>{
  const f=fixture()
  try {
    for (const lang of ['en','zh']) {
      f.translate(lang)
      assert.equal(f.doc.getElementById('ftsharePersistInput').closest('label').hidden,false)
      assert.equal(f.doc.getElementById('ftsharePersistInput').checked,true)
      assert.equal(f.doc.getElementById('runtimeMenuBtn').hidden,false)
      assert.equal(f.doc.getElementById('settingsHarnessHost').getAttribute('aria-current'),'true')
      assert.match(f.doc.querySelector('[data-settings-copy="sourceAutoload"]').textContent,/DeepSeek Harness/)
      assert.match(f.doc.getElementById('settingsSectionUpdates').textContent,/DeepSeek Harness/)
      assert.doesNotMatch(f.doc.getElementById('settingsPopover').textContent,/\b(?:DSH|dsh)\b/)
    }
  } finally {f.window.close()}
})

test('grouped settings keep the expanded section next to its trigger and only one section open',()=>{
  const f=fixture()
  try {
    assert.equal(f.doc.querySelectorAll('.settings-menu-group').length,3)
    f.api.showSettingsSection('overview')
    const trigger=f.doc.querySelector('[data-settings-section="overview"]')
    const panel=f.doc.getElementById('settingsSectionOverview')
    assert.equal(trigger.nextElementSibling,panel)
    assert.equal(trigger.getAttribute('aria-expanded'),'true')
    f.api.showSettingsSection('language')
    assert.equal(panel.hidden,true)
    assert.equal(trigger.getAttribute('aria-expanded'),'false')
    assert.equal(f.doc.querySelectorAll('.settings-section:not([hidden])').length,1)
    f.api.showSettingsSection('language')
    assert.equal(f.doc.querySelectorAll('.settings-section:not([hidden])').length,0)
  } finally {f.window.close()}
})

test('Codex connection failures point to reopening the chart instead of an unavailable local health panel',()=>{
  const code=html.slice(html.indexOf('function ftshareRecoveryPlan('),html.indexOf('function renderFtshareRecovery('))
  for (const app of [false,true]) {
    const plan=runInNewContext(code+';ftshareRecoveryPlan',{window:app?{__FT_KLINE_APP__:{}}:{}})
    const recovery=plan({error:'chart_session_unavailable'})
    assert.equal(recovery.action,app?'help':'runtime')
    assert.equal(recovery.hint,app?'settingsCodexRuntimeHint':'runtimeUnknownHint')
  }
})

test('each host explains manual drawing storage in both languages',()=>{
  for (const [url,app,words] of [
    ['dsh-app://desktop/',false,[/桌面应用/,/desktop app/]],
    ['https://example.test/',false,[/此浏览器/,/this browser/]],
    ['https://example.test/',true,[/当前图表会话/,/session-only/]],
  ]) {
    const f=fixture(app,url)
    try {
      for (const [i,lang] of ['zh','en'].entries()) {
        f.translate(lang)
        const note=f.doc.querySelector('[data-settings-copy="localDataDescription"]').textContent
        assert.match(note,words[i])
        assert.match(note,lang==='zh'?/不含工作台或 AI 绘图/:/exclude workbench and AI drawings/)
        const select=f.doc.getElementById('languageToggle')
        const label=f.doc.getElementById(select.getAttribute('aria-labelledby'))
        assert.equal(label?.dataset.settingsSection,'language')
        assert.ok(label.textContent.trim())
      }
    } finally { f.window.close() }
  }
})
