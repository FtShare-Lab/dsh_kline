import test from 'node:test'
import assert from 'node:assert/strict'
import {startPriceAlertNotices, type PriceNotice} from '../src/client/price-alert-notifications.ts'
const event = {id:'one',symbol:'600036.XSHG',direction:'above',threshold:42,price:43,as_of:1010,source:'fixture',delivery:'pending'}
test('host-wide notices do not need a chart; repeat polls deliver once, retained inbox does not repeat OS toast',async()=>{
  const shown: [string,boolean][]=[]
  let item:PriceNotice={...event}
  const controller=startPriceAlertNotices({read:async()=>[item],claim:async()=>{item={...item,delivery:'claimed'};return true},show:(item,native)=>shown.push([item.id,native]),intervalMs:999999})
  await new Promise(resolve=>setTimeout(resolve,1));await controller.poll();controller.stop()
  assert.deepEqual(shown,[['one',true]])
  const reopened=startPriceAlertNotices({read:async()=>[item],claim:async()=>{throw new Error('must not claim twice')},show:(item,native)=>shown.push([item.id,native]),intervalMs:999999})
  await new Promise(resolve=>setTimeout(resolve,1));reopened.stop()
  assert.deepEqual(shown,[['one',true],['one',false]])
})
test('dispose during a pending read never creates a notification afterward',async()=>{
  let resolve!:(value:PriceNotice[])=>void;let shown=0
  const controller=startPriceAlertNotices({read:()=>new Promise(r=>{resolve=r}),claim:async()=>true,show:()=>shown++,intervalMs:999999})
  controller.stop();resolve([{...event}]);await new Promise(resolve=>setTimeout(resolve,1))
  assert.equal(shown,0)
})
