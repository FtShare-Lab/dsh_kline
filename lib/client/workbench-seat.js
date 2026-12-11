// The visible workbench can borrow the existing classic chart. Scope seats
// to their host and conversation; a tab retained for another chat cannot
// receive this chart. Nothing is written to the user's display preferences.
const seats = new WeakMap();
const listeners = new Set();
function notify() { for (const listener of listeners)
    listener(); }
export function subscribeWorkbenchSeats(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export function workbenchSeat(host, conversationId) {
    let current;
    for (const [element, owner] of seats.get(host) ?? [])
        if (owner === conversationId)
            current = element;
    return current;
}
export function offerWorkbenchSeat(host, conversationId, element) {
    const entries = seats.get(host) ?? new Map();
    seats.set(host, entries);
    entries.set(element, conversationId);
    notify();
    return () => { if (entries.delete(element))
        notify(); };
}
