// The visible workbench can borrow the existing classic chart. Scope seats
// to their host and conversation; a tab retained for another chat cannot
// receive this chart. Nothing is written to the user's display preferences.
const seats = new WeakMap<object, Map<HTMLElement, string | undefined>>()
const listeners = new Set<() => void>()
function notify() { for (const listener of listeners) listener() }
export function subscribeWorkbenchSeats(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function workbenchSeat(host: object, conversationId?: string) {
  let current: HTMLElement | undefined
  for (const [element, owner] of seats.get(host) ?? []) if (owner === conversationId) current = element
  return current
}
export function offerWorkbenchSeat(host: object, conversationId: string | undefined, element: HTMLElement) {
  const entries = seats.get(host) ?? new Map<HTMLElement, string | undefined>()
  seats.set(host, entries)
  entries.set(element, conversationId)
  notify()
  return () => { if (entries.delete(element)) notify() }
}
