import { JSDOM } from 'jsdom'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const html = readFileSync(new URL('../view/kline.html', import.meta.url), 'utf8')
const source = html.slice(html.indexOf('/* Drawing selection and history.'), html.indexOf('/* End drawing interaction. */'))
function fixture() {
  const context: any = { currentSymbol: 'AAPL.US', currentInterval: 'day', currentAdjust: 'none',
    currentCandles: [{ time: 10, close: 100 }, { time: 20, close: 110 }, { time: 30, close: 105 }],
    lastChartPayload: { chartCommands: [] }, window: { __DSH_KLINE_OBSERVATION__: { context_ref: 'view-1' } },
    document: { getElementById: () => null }, workbenchCopy: (zh: string) => zh, Map, Set }
  const api = runInNewContext(source + ';({ state:drawingInteraction, anchors:drawingAnchors, edit:drawingAnchorEdit, key:drawingInteractionKey, history:drawingHistory, record:drawingRecordApplication, selected:drawingSelectedCommand, render:renderDrawingInteraction, bounds:drawingPlotBounds, editor:renderSelectedAnchorEditor })', context)
  return { api, context }
}
test('dragging ABC changes only the named endpoint under the same object ID', () => {
  const { api } = fixture()
  const points = ['A', 'B', 'C'].map((label, i) => ({ label, time: (i + 1) * 10, price: 100 + i }))
  const edit = api.edit({ type: 'DRAW_AGENT_POLYLINE', id: 'abc-1', points }, 2, { time: 40, price: 95 })
  assert.deepEqual(JSON.parse(JSON.stringify(edit)), { kind: 'labeled_polyline', action: 'update', object_id: 'abc-1', point_label: 'C', point_time: '40', point_price: 95 })
  assert.equal(points[2].price, 102)
})
test('channel drag preserves untouched anchors and Fibonacci retains its object type', () => {
  const { api } = fixture()
  const channel = { type: 'DRAW_AGENT_CHANNEL', id: 'channel-1' }
  assert.equal(api.edit(channel, 2, { time: 20, price: 90 }).parallel_price, 90)
  assert.ok(!('start_time' in api.edit(channel, 2, { time: 20, price: 90 })))
  assert.equal(api.edit({ type: 'DRAW_AGENT_FIBONACCI', id: 'fib-1' }, 0, { time: 10, price: 90 }).kind, 'fibonacci_retracement')
})
test('one confirmed multi-object application is one undo entry; duplicate receipts do not duplicate history', () => {
  const { api } = fixture()
  const entry = { token: 'batch-1', key: api.key(), event: null }
  api.record(entry); api.record(entry)
  assert.equal(api.history().undo.length, 1)
  api.record({ token: 'undo-1', key: api.key(), event: { session: 'batch-1', direction: 'undo' } })
  assert.equal(api.history().undo.length, 0); assert.equal(api.history().redo.length, 1)
  api.record({ token: 'redo-1', key: api.key(), event: { session: 'batch-1', direction: 'redo' } })
  assert.equal(api.history().undo.length, 1); assert.equal(api.history().redo.length, 0)
})
test('a new edit invalidates redo, and another instrument cannot inherit selection or history', () => {
  const { api, context } = fixture()
  api.record({ token: 'one', key: api.key() })
  api.record({ token: 'undo-one', key: api.key(), event: { session: 'one', direction: 'undo' } })
  api.record({ token: 'two', key: api.key() })
  assert.equal(api.history().redo.length, 0)
  context.lastChartPayload.chartCommands = [{ id: 'two', type: 'DRAW_HORIZONTAL_LINE', price: 100 }]
  api.state.selected = { id: 'two', key: api.key() }
  assert.ok(api.selected())
  context.currentSymbol = 'MSFT.US'
  assert.equal(api.selected(), null); assert.equal(api.history().undo.length, 0)
})
test('computed shape groups have no draggable anchors, keeping recognition evidence intact', () => {
  const { api } = fixture()
  assert.equal(api.anchors({ type: 'DRAW_AGENT_PRICE_PATTERN' }).length, 0)
  assert.equal(api.anchors({ type: 'DRAW_AGENT_NINE_COUNT' }).length, 0)
})

test('selecting a visible channel renders all three labelled, draggable handles', () => {
  const { api, context } = fixture()
  const children: any[] = []
  const layer = { replaceChildren: () => { children.length = 0 }, append: (child:any) => children.push(child) }
  context.document = { getElementById: (id:string) => id === 'drawingSelectionLayer' ? layer
    : id === 'klineChart' ? { getBoundingClientRect: () => ({ width: 800, height: 400, top: 0 }) } : null,
    querySelector: () => null, createElement: () => ({ style: {}, dataset: {}, setAttribute() {}, addEventListener() {} }) }
  context.viewLanguage = 'en'; context.workbenchMutationActive = false; context.fmt = (n:number) => String(n)
  context.kchart = { convertToPixel: () => [{ x: 100, y: 120 }], getDom: (_pane:string, position:string) => ({
    getBoundingClientRect: () => position === 'main' ? { left: 60, right: 800, top: 0, bottom: 350 } : { left: 0, right: 800, top: 0, bottom: 350 } }) }
  const originalGet = context.document.getElementById
  context.document.getElementById = (id:string) => id === 'klineChart' ? { getBoundingClientRect: () => ({ left: 0, width: 800, height: 400, top: 0 }) } : originalGet(id)
  context.lastChartPayload.chartCommands = [{ id: 'channel', type: 'DRAW_AGENT_CHANNEL', interval: 'day',
    from: { time: 10, price: 120 }, to: { time: 30, price: 100 }, parallel: { time: 20, price: 90 } }]
  api.state.selected = { id: 'channel', key: api.key() }
  api.render()
  assert.equal(children.length, 3)
  assert.deepEqual(children.map(child => child.title), ['Start · 120', 'End · 100', 'Parallel · 90'])
  assert.equal(children[2].dataset.anchorIndex, '2')
  assert.equal(children[0].style.left, '160px', 'SDK x coordinates must include the left price-axis offset')
})


test('searching another already-open symbol restores its saved drawing payload instead of fetching and erasing it', async () => {
  const source = html.slice(html.indexOf('async function openTickerSymbolChart('), html.indexOf('async function openLauncherDefaultChart('))
  const calls:any[] = []
  const open = runInNewContext(source + ';openTickerSymbolChart', {
    resolveSymbolIdentity: (symbol:string) => ({ symbol }), workspaceTabForSymbol: () => ({ id: 'QQQ.US' }),
    activeWorkspaceTabId: 'AAPL.US', closeSearchResults: () => calls.push('close'),
    selectWorkspaceTab: async (id:string) => calls.push(id), setSecurityTab: (tab:string) => calls.push(tab),
    isIntradayRange: () => false, openSymbol: () => { throw Error('must not refetch saved chart') }
  })
  await open('QQQ.US', 'QQQ')
  assert.deepEqual(calls, ['close', 'QQQ.US', 'chart'])
})


test('saved polylines open with their own labels and keep drafts until a single guarded Save', () => {
  const {api,context} = fixture(), {window} = new JSDOM('<div id="drawingAnchorEditor"></div>')
  context.document = window.document; context.viewLanguage = 'en'; context.workbenchMutationActive = false
  const edits:any[] = []; context.drawingPerform = async (e:any) => edits.push(e)
  context.WORKBENCH_KINDS = {abc:'labeled_polyline'}; context.closeDrawingWorkbench = context.workbenchInvalidate = () => {}
  const managed = html.slice(html.indexOf('function workbenchManagedObjects('),html.indexOf('function renderDrawingWorkbench('))
  const select = html.slice(html.indexOf('function selectWorkbenchObject('),html.indexOf('function resetChartViewport('))
  const selectSaved = runInNewContext(managed + select + ';selectWorkbenchObject', context)
  for (const labels of [['L','R'],['A','B','C'],['0','A','B','C'],['起点','W','X','a','b','c'],Array.from('12345678')]) {
    const cmd = {id:'P',type:'DRAW_AGENT_POLYLINE',label:'ABC浪',points:labels.map((label,i)=>({label,time:i+1,price:i+20}))}
    context.lastChartPayload.chartCommands = [cmd]
    context.captureChartContext = () => ({state:'ready',drawings:[{id:'P',origin:'ai',interval:'day',kind:'labeled_polyline',points:cmd.points}]})
    api.state.selected = null; selectSaved('P'); assert.equal(api.selected()?.id,'P')
    api.editor(cmd,false)
    const editor = window.document.querySelector('#drawingAnchorEditor')!
    const [name,price] = editor.querySelectorAll('input')
    const point = editor.querySelector('select')!, form = editor.querySelector('form')!
    assert.deepEqual(Array.from(point.options,o=>o.value),labels)
    point.value = labels.at(-1)!; point.dispatchEvent(new window.Event('change'))
    name.value = 'W-X-Y'; price.value = '19.48'
    api.editor(cmd,false); assert.equal(editor.querySelector('form'),form)
    form.requestSubmit()
    assert.deepEqual(JSON.parse(JSON.stringify(edits.at(-1))),{kind:'labeled_polyline',action:'update',object_id:'P',name:'W-X-Y',point_label:labels.at(-1),point_price:19.48})
  }
  assert.equal(edits.length,5); window.close()
})

test('undo and redo describe the confirmed target across deletion, rename and batches', () => {
  const {api,context} = fixture()
  const {targets,title} = runInNewContext('({targets:drawingChangeTargets,title:drawingHistoryTitle})',context)
  const old = {id:'P',type:'DRAW_AGENT_POLYLINE',label:'ABC'}, renamed = {...old,label:'W-X-Y'}
  assert.equal(targets([old],[])[0].label,'ABC')
  assert.equal(title('undo',null,false),'当前图没有可撤销的修改')
  const entry = {token:'change',key:api.key(),targets:targets([old],[renamed])}; api.record(entry); api.record(entry)
  assert.match(title('undo',api.history().undo.at(-1),false),/W-X-Y/)
  api.record({token:'undo',key:api.key(),event:{direction:'undo',session:'change'}})
  assert.match(title('redo',api.history().redo.at(-1),false),/W-X-Y/)
  assert.match(title('undo',{targets:targets([old],[renamed,{...old,id:'Q'}])},false),/2 个图形/)
})
test('offscreen point count changes with the time window and missing data cannot be fitted', () => {
  const {context} = fixture(), {window} = new JSDOM('<span id="drawingViewportHint"></span><button id="drawingFitPolyline"></button>')
  context.document = window.document
  const cmd = {type:'DRAW_AGENT_POLYLINE',points:[{time:10},{time:20},{time:30}]}
  const render = runInNewContext('renderPolylineViewport',context)
  context.kchart = { getVisibleRange:()=>({from:1,to:3}) }
  const hint = window.document.querySelector('span')!, btn = window.document.querySelector('button')!
  render(cmd,false); assert.match(hint.textContent!,/1 个锚点/); assert.equal(btn.hidden,false)
  context.kchart.getVisibleRange = ()=>({from:0,to:3}); render(cmd,false); assert.ok(hint.hidden && btn.hidden)
  cmd.points[0].time=1; render(cmd,false); assert.match(hint.textContent!,/已加载/); assert.ok(btn.hidden)
  window.close()
})
test('rejected ABC evidence is localized and read-only, and insufficient pivots have a separate explanation', () => {
  const {window} = new JSDOM('<div id="list"></div>'), list = window.document.querySelector('div')!
  const src = html.slice(html.indexOf('function renderAbcReview('),html.indexOf('async function findWorkbenchCandidates('))
  for (const en of [false,true]) {
    const render = runInNewContext(src+';renderAbcReview',{document:window.document,workbenchCopy:(z:string,e:string)=>en?e:z,fmtCandleTimestamp:String,formatPrice:String})
    render(list,{review_sequence:{first_blocker:'b_retracement',message:'B 段回撤未通过。',points:Array.from('0ABC',(label,i)=>({label,time:i,price:i+10}))}})
    assert.match(list.textContent!,en?/30–80%/:/B 段回撤/)
    assert.equal(list.querySelectorAll('details li').length,4)
    assert.equal(list.querySelectorAll('button,input,a').length,0)
    render(list,{confirmed_pivots:[]}); assert.match(list.textContent!,en?/Fewer than four/:/不足四个/); assert.equal(list.querySelector('details'),null)
  }
  window.close()
})
