import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { offerWorkbenchSeat, subscribeWorkbenchSeats, workbenchSeat } from '../src/client/workbench-seat.ts'

test('only a visible seat for the matching host and conversation can receive the classic chart', () => {
  const {window} = new JSDOM(), host = {}, otherHost = {}
  const a = window.document.createElement('div'), b = window.document.createElement('div')
  let changes = 0
  const stop = subscribeWorkbenchSeats(() => changes++)
  const releaseA = offerWorkbenchSeat(host, 'chat-a', a)
  const releaseB = offerWorkbenchSeat(host, 'chat-b', b)
  assert.equal(workbenchSeat(host, 'chat-b'), b)
  assert.equal(workbenchSeat(host, 'chat-a'), a)
  assert.equal(workbenchSeat(host), undefined)
  assert.equal(workbenchSeat(otherHost, 'chat-a'), undefined)
  releaseA()
  assert.equal(workbenchSeat(host, 'chat-b'), b)
  stop()
  releaseB()
  assert.equal(workbenchSeat(host, 'chat-b'), undefined)
  assert.equal(changes, 3)
  window.close()
})

test('closing a retained tab cannot remove another visible seat for the same scope', () => {
  const {window} = new JSDOM(), host = {}
  const first = window.document.createElement('div'), second = window.document.createElement('div')
  const closeFirst = offerWorkbenchSeat(host, undefined, first)
  const closeSecond = offerWorkbenchSeat(host, undefined, second)
  assert.equal(workbenchSeat(host), second)
  closeFirst()
  assert.equal(workbenchSeat(host), second)
  closeSecond()
  assert.equal(workbenchSeat(host), undefined)
  window.close()
})
