import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=readFileSync(new URL('../view/kline.html',import.meta.url),'utf8')
const source=html.slice(html.indexOf('// Watchlist inspection and drawing recipes.'),html.indexOf('function workbenchCopy('))
function fixture(overrides:any={}) {
  const fields:any={};const calls:any[]=[]
  const element=(id:string)=>fields[id]??=( {value:'',textContent:'',innerHTML:'',disabled:false,hidden:false,showModal(){},close(){}} )
  const context:any={document:{getElementById:element},viewLanguage:'zh',watchlist:[],watchlistGroups:[{id:'default',name:'默认'}],activeWatchlistGroupId:'default',
    escapeHtml:(value:any)=>String(value).replaceAll('<','&lt;').replaceAll('"','&quot;'),t:(key:string)=>key,
    crypto:{randomUUID:()=>`request-${calls.length}`},drawingInteraction:{busy:false},workbenchMutationActive:false,
    renderDrawingInteraction(){},drawingFreshBinding:async()=>({context_ref:'a'.repeat(32),symbol:'A.US'}),
    workbenchTool:async(name:string,args:any)=>{calls.push({name,args});return {ok:true,status:calls.length===1?'queued':'applied'}},
    callTool:async(name:string,args:any)=>{calls.push({name,args});return {structuredContent:{ok:true,results:args.request.symbols.map((symbol:string)=>({ok:true,symbol,latest:{close:42},inspection:{trend:'mixed',position:'above_ma60',temperature:'neutral',rsi:50},as_of:'2026-12-09',source:'fixture',adjust:'none',status:'closed'}))}}},...overrides}
  const api=runInNewContext(source+';({run:runWatchlistInspection,stop:stopWatchlistInspection,render:renderWatchlistInspection,apply:applyDrawingTemplate,capture:captureDrawingTemplate,results:()=>inspectionResults,draft:()=>templateDraftRecipes})',context)
  return {api,context,fields,element,calls}
}
test('inspection batches and deduplicates the actual current group, renders dated results without opening charts',async()=>{
  const f=fixture({watchlist:[...Array.from({length:17},(_,i)=>({symbol:`S${i}.US`,groupId:'default'})),{symbol:'S0.US',groupId:'default'},{symbol:'OTHER.US',groupId:'other'}]})
  await f.api.run()
  assert.deepEqual(f.calls.map(call=>call.args.request.symbols.length),[8,8,1])
  assert.ok(f.calls.every(call=>call.name==='scan_kline'))
  assert.equal(f.api.results().length,17)
  assert.match(f.fields.inspectionRows.innerHTML,/2026-12-09/)
  assert.match(f.fields.inspectionRows.innerHTML,/fixture · none · closed/)
  assert.equal(f.fields.inspectionCancel.hidden,true)
})
test('stopping inspection prevents a late batch from changing retained results or launching another batch',async()=>{
  let release!:(value:any)=>void
  const f=fixture({watchlist:Array.from({length:9},(_,i)=>({symbol:`S${i}.US`,groupId:'default'})),callTool:()=>new Promise(resolve=>{release=resolve})})
  const pending=f.api.run();f.api.stop();release({structuredContent:{ok:true,results:[{ok:true,symbol:'late'}]}});await pending
  assert.equal(f.api.results().length,0)
  assert.match(f.fields.inspectionProgress.textContent,/已停止/)
})
test('template status checks reuse the original task ID until confirmed and do not resend with a fresh ID',async()=>{
  const f=fixture();f.element('templateSelect').value='box'
  await f.api.apply();await f.api.apply()
  assert.equal(f.calls.length,2)
  assert.equal(f.calls[0].args.request_id,f.calls[1].args.request_id)
  assert.ok(f.calls.every(call=>call.name==='workbench_apply_template'))
  assert.match(f.fields.templateStatus.textContent,/已确认应用/)
})
test('capturing box plus exact boundary levels saves a recipe, while unrelated absolute lines are rejected',()=>{
  const f=fixture({currentInterval:'day',lastChartPayload:{chartCommands:[
    {type:'DRAW_AGENT_RECTANGLE',id:'box',interval:'day',lower_price:30.60,upper_price:36.63,color:'warning'},
    {type:'DRAW_HORIZONTAL_LINE',id:'lo',price:30.60},
    {type:'DRAW_HORIZONTAL_LINE',id:'hi',price:36.63}]}})
  f.api.capture();assert.equal(f.api.draft()[0].tool,'box_levels')
  assert.ok(!JSON.stringify(f.api.draft()).includes('30.6'))
  f.context.lastChartPayload.chartCommands[1].price=31
  assert.throws(()=>f.api.capture(),/无法自动重算/)
})
