import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rememberConfirmedDrawings, restoreConfirmedDrawings, markConfirmedDrawingReopen } from '../src/client/drawing-library.ts'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = 'a'.repeat(32)
const line = {type:'DRAW_HORIZONTAL_LINE',id:'line-A',price:100,interval:'day',color:'info'}
function payload(symbol='A.US', commands:any[]=[line]):any {
  return {symbol,interval:'day',interval_value:1,adjust:'none',data_meta:{source:'fixture'},
    _live_chart_session:source,_live_application_pending:false,
    chartCommands:[{type:'SET_CANDLES',rows:[{time:1,close:100},{time:2,close:101}]},...commands]}
}
function storage() {
  const data=new Map<string,string>()
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
}
test('A -> B -> fresh analysis of A inherits confirmed geometry and keeps new rows',()=>{
  const s=storage()
  rememberConfirmedDrawings(s,'conversation-1',payload())
  rememberConfirmedDrawings(s,'conversation-1',payload('B.US',[{...line,id:'B'}]))
  const fresh=payload('A.US',[])
  fresh.chartCommands[0].rows=[{time:3,close:102},{time:4,close:103}]
  const restored=restoreConfirmedDrawings(s,'conversation-1',fresh)
  assert.equal(restored._live_chart_session,source)
  assert.equal(restored.drawing_reopen,true)
  assert.deepEqual(restored.chartCommands,[...fresh.chartCommands,line])
  assert.equal(restoreConfirmedDrawings(s,'another-conversation',fresh),undefined)
})
test('source, adjustment, interval and authoritative incoming drawings are never overwritten',()=>{
  const s=storage();rememberConfirmedDrawings(s,'C',payload())
  for(const patch of [{adjust:'forward'},{interval:'week'},{interval_value:5},{data_meta:{source:'other'}},
    {drawing_guard:{}},{view_source_guard:{}},{_live_application_pending:true}]) {
    assert.equal(restoreConfirmedDrawings(s,'C',{...payload('A.US',[]),...patch}),undefined)
  }
  assert.equal(restoreConfirmedDrawings(s,'C',payload()),undefined)
})
test('pending drawings cannot replace a checkpoint, and deleting the last drawing creates a tombstone',()=>{
  const s=storage();rememberConfirmedDrawings(s,'C',payload())
  rememberConfirmedDrawings(s,'C',{...payload('A.US',[]),_live_application_pending:true})
  assert.equal(restoreConfirmedDrawings(s,'C',payload('A.US',[])).chartCommands.at(-1).id,'line-A')
  rememberConfirmedDrawings(s,'C',payload('A.US',[]))
  assert.equal(restoreConfirmedDrawings(s,'C',payload('A.US',[])),undefined)
})
test('computed sequences are not replayed on changed candles',()=>{
  const s=storage();rememberConfirmedDrawings(s,'C',payload('A.US',[{type:'DRAW_AGENT_SERIES_LINE',id:'ma'}]))
  assert.ok(restoreConfirmedDrawings(s,'C',payload('A.US',[])))
  const changed=payload('A.US',[]);changed.chartCommands[0].rows[1].close=120
  assert.equal(restoreConfirmedDrawings(s,'C',changed),undefined)
})

test('real confirmed-view callback replaces a restored checkpoint after an edit or deletion',()=>{
  const html=readFileSync(new URL('../view/kline.html',import.meta.url),'utf8')
  const callback=html.slice(html.indexOf('function confirmLiveDrawingApplication('),html.indexOf('/* Drawing selection and history.'))
  for(const commands of [[{...line,price:3780}],[]]) {
    const s=storage();rememberConfirmedDrawings(s,'C',payload())
    const restored=restoreConfirmedDrawings(s,'C',payload('A.US',[]))
    assert.equal(restored.drawing_reopen,true)
    const applied={...restored,_live_chart_session:'b'.repeat(32),_live_application_pending:true,
      chartCommands:[restored.chartCommands[0],...commands]}
    const context:any={pendingLiveDrawingPayload:applied,lastChartPayload:applied,
      window:{__DSH_KLINE_SAVE_VIEW__:(next:any)=>rememberConfirmedDrawings(s,'C',next)},
      drawingInteraction:{pending:null},rememberWorkspaceTab:()=>{},renderDrawingInteraction:()=>{}}
    runInNewContext(callback+';confirmLiveDrawingApplication("'+applied._live_chart_session+'")',context)
    const reopened=restoreConfirmedDrawings(s,'C',payload('A.US',[]))
    if(commands.length) {
      assert.equal(reopened._live_chart_session,applied._live_chart_session)
      assert.equal(reopened.chartCommands.at(-1).price,3780)
    } else assert.equal(reopened,undefined,'deleting the final object must not restore the original line')
  }
})

test('static checkpoints are independent of package version and range presets',()=>{
  const s=storage();rememberConfirmedDrawings(s,'C',{...payload(),version:'0.7.2-dev',range_key:'5y'})
  const next={...payload('A.US',[]),version:'0.8.0-dev',range_key:'custom'}
  assert.equal(restoreConfirmedDrawings(s,'C',next).chartCommands.at(-1).id,'line-A')
})


test('a confirmed incoming workspace already containing drawings is marked for receipt revalidation too',()=>{
  const incoming=payload()
  assert.equal(markConfirmedDrawingReopen(incoming).drawing_reopen,true)
  for(const patch of [{_live_application_pending:true},{drawing_guard:{}},{view_source_guard:{}},{_live_chart_session:'invalid'}])
    assert.equal(markConfirmedDrawingReopen({...incoming,...patch}).drawing_reopen,undefined)
})
test('the real reopened-chart hydration forces a read-only source retry after rendering becomes ready',()=>{
  const html=readFileSync(new URL('../view/kline.html',import.meta.url),'utf8')
  const start=html.indexOf('    if (structured.drawing_reopen) {')
  const end=html.indexOf('    window.__DSH_KLINE_SAVE_VIEW__',start)
  let retries=0
  const structured:any={drawing_reopen:true,local_render:false}
  const context:any={structured,window:{__DSH_KLINE_RETRY_SOURCE__:()=>{assert.equal(structured.local_render,true);retries++}}}
  runInNewContext(html.slice(start,end),context)
  assert.equal(retries,1)
})
