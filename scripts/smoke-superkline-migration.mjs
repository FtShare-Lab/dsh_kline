// Run against real DSH Web + dshmarket. Only a temporary profile and a
// read-only loopback npm fixture see the unpublished candidate. No npm publish.
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, writeFile, appendFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { waitForBackendReady } from './smoke-service-readiness.mjs'

const [oldFile, newFile] = process.argv.slice(2)
assert.ok(oldFile && newFile, 'Usage: node scripts/smoke-superkline-migration.mjs OLD.tgz NEW.tgz')
const bin = resolve(process.env.DSH_KLINE_TEST_DSH_BIN || 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const old = '@ftshare-lab/dsh-kline', next = 'superkline'
const packs = new Map()
for (const [file, expected] of [[oldFile, old], [newFile, next]]) {
  const bytes = await readFile(file)
  const manifest = JSON.parse(execFileSync('tar', ['-xOf', resolve(file), 'package/package.json'], {encoding:'utf8'}))
  assert.equal(manifest.name, expected)
  packs.set(expected, {bytes, manifest})
}
const listing = JSON.parse(await readFile(new URL('../docs/market-listing.json', import.meta.url)))
assert.equal(listing.npm, next)
assert.deepEqual(listing.previousNpm, [old])
const root = await mkdtemp(join(tmpdir(), 'superkline-upgrade-'))
const home = join(root, 'home'), profile = join(home, 'profiles/web')
const keyFile = join(root, 'fixture.json')
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(FTSHARE_|FT_KLINE_|DSH_KLINE_|DSHM_|DSH_HOME$)/.test(key)))
Object.assign(env, {DSH_HOME:home, DSH_KLINE_RUNTIME_DIR:join(root,'runtime'), DSH_KLINE_STATE_DIR:join(root,'state'),
  DSH_KLINE_CACHE_DIR:join(root,'cache'), DSH_KLINE_CHART_PORT:'0', FTSHARE_API_KEY_FILE:keyFile, COREPACK_ENABLE_PROJECT_SPEC:'0'})
if (process.env.DSH_KLINE_TEST_VENV) env.DSH_KLINE_VENV = process.env.DSH_KLINE_TEST_VENV
const registry = createServer((req, res) => {
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405).end(); return}
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1))
  const json = data => {res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(data))}
  if (path === 'plugins.json') return json({categories:['tools'],plugins:[{...listing, owner:'FTShare-Lab', version:packs.get(next).manifest.version}]})
  for (const [name, {bytes, manifest}] of packs) {
    const archive = name === next ? 'new.tgz' : 'old.tgz'
    if (path === archive) return res.end(bytes)
    if (path !== name && !path.startsWith(name+'/')) continue
    const pkg = {...manifest, dist:{tarball:base+'/'+archive,integrity:'sha512-'+createHash('sha512').update(bytes).digest('base64')}}
    if (path === name) return json({name,'dist-tags':{latest:pkg.version}, versions:{[pkg.version]:pkg},time:{[pkg.version]:'2020-01-01T00:00:00Z'}})
    if ([name+'/latest',name+'/'+pkg.version].includes(path)) return json(pkg)
    return res.writeHead(404).end()
  }
  res.writeHead(302,{Location:'https://registry.npmjs.org'+new URL(req.url,'http://localhost').pathname}).end()
})
registry.listen(0,'127.0.0.1')
await once(registry,'listening')
const base = 'http://127.0.0.1:'+registry.address().port
Object.assign(env,{DSHM_REGISTRY_URL:base+'/plugins.json',DSHM_NPM_MIRROR:base})
let child, exit, origin, cookie, launchUrl, browser, page
let port = 0
const cli = async args => {await promisify(execFile)(process.execPath,[bin,...args],{cwd:root,env,timeout:180_000,maxBuffer:16e6})}
async function boot() {
  let stdout = ''
  child=spawn(process.execPath,[bin,'--profile','web','--host','127.0.0.1','--port',String(port),'--no-open'],{cwd:root,env,stdio:['ignore','pipe','ignore']})
  exit=once(child,'exit')
  child.stdout.on('data',buf=>{stdout=(stdout+buf).slice(-40_000)})
  const end=Date.now()+120_000
  let url
  while (!(url=stdout.match(/dsh web: (http:\/\/[^\s]+)/)?.[1])) {
    assert.ok(Date.now()<end && child.exitCode===null,'isolated host did not start')
    await delay(100)
  }
  launchUrl=url
  origin=new URL(url).origin
  port=Number(new URL(url).port)
  const login=await fetch(url,{redirect:'manual'})
  assert.equal(login.status,303)
  cookie=login.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
  const ready=await waitForBackendReady(async()=>{
    const r=await fetch(origin+'/dsh-kline/healthz',{headers:{Cookie:cookie}})
    return {status:r.status,text:await r.text()}
  })
  assert.equal(ready.status,200,'plugin backend unavailable after boot')
}
async function stop() {
  if (!child) return
  if (child.exitCode===null && child.signalCode===null) {
    child.kill()
    const force=setTimeout(()=>child.kill('SIGKILL'),8000)
    try {await exit} finally {clearTimeout(force)}
  }
  child=undefined
}
async function post(path, args) {
  const res=await fetch(origin+path,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(180_000)})
  assert.equal(res.status,200,'unexpected response for '+path)
  const data=await res.json()
  return data.structuredContent || data
}
const tool=(name,args={})=>post('/dsh-kline/api/tools/'+name,args)
// Optional browser acceptance uses the same browser context AND the same
// loopback origin across the old/new host restart, just like a returning user.
async function chartSettings(first) {
  if (!process.env.SUPERKLINE_TEST_PLAYWRIGHT) return
  if (first) {
    const {chromium}=await import(process.env.SUPERKLINE_TEST_PLAYWRIGHT)
    browser=await chromium.launch({headless:true,executablePath:process.env.SUPERKLINE_TEST_CHROME || undefined})
    page=await browser.newPage({locale:'zh-CN',viewport:{width:1500,height:900}})
  }
  await page.goto(launchUrl)
  const rail=page.locator('button.dsh-kline-rail')
  await rail.waitFor()
  const dismiss=async()=> {
    const next=page.getByRole('button',{name:'继续',exact:true})
    if (await next.isVisible() && await next.isEnabled()) await next.click()
    const close=page.getByRole('dialog').getByRole('button',{name:'关闭',exact:true})
    if (await close.isVisible()) await close.click()
  }
  await delay(1100)
  await dismiss()
  await delay(450)
  if (await rail.getAttribute('aria-expanded')!=='true') await rail.click()
  await page.locator('#settingsBtn').waitFor()
  await dismiss()
  const skip=page.locator('#welcomeLaterBtn')
  if (first && await skip.isVisible()) await skip.click()
  if (!first) {
    assert.equal(await skip.isVisible(),false,'returning user should not see first-run onboarding')
    const panel = page.locator('aside.dsh-kline-panel')
    assert.equal(await rail.getAttribute('aria-controls'), await panel.getAttribute('id'))
    const openLabel = await rail.getAttribute('aria-label')
    await rail.press('Space')
    await page.waitForFunction(() => document.querySelector('button.dsh-kline-rail')?.getAttribute('aria-expanded') === 'false')
    assert.equal(await panel.getAttribute('aria-hidden'), 'true')
    assert.notEqual(await rail.getAttribute('aria-label'), openLabel)
    await rail.press('Enter')
    await page.waitForFunction(() => document.querySelector('button.dsh-kline-rail')?.getAttribute('aria-expanded') === 'true')
    assert.equal(await panel.getAttribute('aria-hidden'), 'false')
    assert.equal(await rail.getAttribute('aria-label'), openLabel)
  }
  await page.locator('#settingsBtn').click()
  await page.locator('[data-settings-section="theme"]').click()
  if (first) {
    await page.locator('#themeToggle').selectOption('dark')
    await page.locator('#colorModeToggle').selectOption('international')
  }
  assert.equal(await page.locator('#themeToggle').inputValue(),'dark')
  assert.equal(await page.locator('#colorModeToggle').inputValue(),'international')
  if (!first) {
    assert.equal(await page.locator('#brandProduct').textContent(),'超级K线助手')
    await page.locator('[data-settings-section="language"]').click()
    for (const [lang, title] of [['en','Super K-Line'], ['zh','超级K线助手']]) {
      await page.locator('#languageToggle').selectOption(lang)
      assert.equal(await page.locator('#brandProduct').textContent(),title)
      assert.equal(await page.locator('#productBrand').getAttribute('aria-label'),title)
      assert.equal(await page.locator('.settings-about-brand strong').textContent(),title)
      assert.equal(await page.locator('.welcome-product').textContent(),title)
    }
    await page.locator('#settingsCloseBtn').click()
    const watchlistToggle = page.locator('#watchlistRailToggle')
    if (await watchlistToggle.getAttribute('aria-expanded') !== 'true') await watchlistToggle.click()
    await page.locator('#watchlistRailGroupSelect').selectOption('fixture')
    assert.match(await page.locator('#watchlistRailItems').innerText(),/贵州茅台/)
    console.log('PASS: same browser origin, same theme and price colors, migrated watchlist visible, no first-run dialog.')
  }
}
try {
  await mkdir(home)
  await cli(['--profile','web','--dump-config'])
  await writeFile(join(profile,'.npmrc'),'registry='+base+'/\n')
  await appendFile(join(profile,'pnpm-workspace.yaml'),'\nminimumReleaseAgeExclude:\n  - "@ftshare-lab/dsh-kline"\n  - "superkline"\n')
  await cli(['plugin','--profile','web','add',old+'@'+packs.get(old).manifest.version,'dshmarket@1.86.1'])
  await boot()
  assert.ok((await tool('watchlist_save',{watchlist:{groups:[{id:'default',name:'默认'},{id:'fixture',name:'迁移验证'}],items:[{symbol:'600519.SH',name:'贵州茅台',groupId:'fixture'},{symbol:'600036.SH',name:'招商银行',groupId:'fixture'},{symbol:'000001.SZ',name:'平安银行',groupId:'default'}]}})).ok)
  const before=(await tool('watchlist_get')).watchlist
  assert.equal(before.items.length,3)
  assert.equal(before.items.filter(item=>item.groupId==='fixture').length,2)
  assert.equal((await tool('configure_ftshare',{api_key:randomBytes(24).toString('hex'),persist:true,test_connection:false})).persistent,true)
  const digest=async()=>createHash('sha256').update(await readFile(keyFile)).digest('hex')
  const originalSettings=await digest()
  await chartSettings(true)
  const discovery = await fetch(origin+'/dsh-market/updates?force=1', {
    headers: {Cookie:cookie}, signal: AbortSignal.timeout(90_000),
  })
  assert.equal(discovery.status,200)
  const offer = (await discovery.json()).updates?.[old]?.sourceMigration
  assert.deepEqual(offer,{kind:'npm-rename',from:old,target:next},'the market must offer the migration to an existing installation')
  assert.ok((await post('/dsh-market/migrate-source',{kind:offer.kind,name:offer.from,to:offer.target})).ok)
  await stop()
  await boot()
  const installed=JSON.parse(await readFile(join(profile,'package.json')))
  assert.ok(installed.dependencies[next])
  assert.equal(installed.dependencies[old],undefined)
  assert.deepEqual(installed.dsh.profile.bundles.filter(n=>n===old || n===next),[next])
  assert.deepEqual((await tool('watchlist_get')).watchlist,before)
  assert.equal(await digest(),originalSettings)
  const settings=(await tool('data_source_status')).providers.ftshare
  assert.ok(settings.configured && settings.persistent)
  await chartSettings(false)
  console.log('PASS: DSH Market migrated the existing install; after restart one bundle loads, group membership and persisted settings are unchanged.')
} finally {
  await browser?.close()
  await stop()
  registry.closeAllConnections()
  await new Promise(done=>registry.close(done))
  await rm(root,{recursive:true,force:true,maxRetries:3})
}
