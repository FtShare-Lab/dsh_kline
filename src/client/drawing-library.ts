/** Confirmed drawing checkpoints, scoped by the caller's conversation storage key.
 * The original session is retained so the backend verifies its apply/source
 * receipt before rebinding drawings to a newly loaded candle window.
 */
const DRAWINGS = new Set(['DRAW_HORIZONTAL_LINE', 'DRAW_AGENT_TREND_LINE', 'DRAW_AGENT_CHANNEL',
  'DRAW_AGENT_RECTANGLE', 'DRAW_AGENT_FIBONACCI', 'DRAW_AGENT_POLYLINE', 'DRAW_AGENT_ANNOTATION',
  'DRAW_AGENT_SERIES_LINE', 'DRAW_AGENT_PRICE_BAND', 'DRAW_AGENT_PRICE_STICKS',
  'DRAW_AGENT_PRICE_PATTERN', 'DRAW_AGENT_NINE_COUNT'])
const SEQUENCES = new Set(['DRAW_AGENT_SERIES_LINE', 'DRAW_AGENT_PRICE_BAND', 'DRAW_AGENT_PRICE_STICKS',
  'DRAW_AGENT_PRICE_PATTERN', 'DRAW_AGENT_NINE_COUNT'])
const TOKEN = /^[A-Za-z0-9_-]{32}$/
const MAX_BYTES = 2 * 1024 * 1024
interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void }

/** A confirmed incoming workspace may already contain its drawings, so it
 * need not have taken the separate empty-chart restoration branch. */
export function markConfirmedDrawingReopen(payload: any): any {
  if (payload?._live_application_pending !== false || !TOKEN.test(payload?._live_chart_session ?? '')
    || payload.drawing_guard || payload.view_source_guard) return payload
  return {...payload, drawing_reopen: true}
}

function binding(payload: any): string | undefined {
  if (!payload?.symbol || !payload.interval || payload.workspace_mode === 'launcher') return
  const meta = payload.data_meta || payload.dataMeta || {}
  // Unknown source/adjustment is not sufficient authority to reuse geometry.
  const provider = meta.source || payload.provider
  if (!provider || typeof payload.adjust !== 'string') return
  return JSON.stringify([payload.symbol, payload.interval, payload.interval_value ?? null,
    payload.adjust, provider, meta.volume_unit ?? payload.volume_unit ?? null,
    meta.volume_adjustment ?? null, meta.price_adjustment ?? null, meta.timestamp_convention ?? null])
}
function rows(payload: any): string {
  return JSON.stringify(payload?.chartCommands?.find((c: any) => c.type === 'SET_CANDLES')?.rows ?? null)
}
function records(storage: Storage, key: string): any[] {
  try {
    const raw = storage.getItem(key)
    if (!raw || raw.length > MAX_BYTES) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(-32) : []
  } catch { return [] }
}

export function rememberConfirmedDrawings(storage: Storage, key: string, payload: any): void {
  const source = payload?._live_chart_session, identity = binding(payload)
  if (!identity || !TOKEN.test(source ?? '') || payload._live_application_pending !== false
    || payload.drawing_guard || payload.view_source_guard || payload.drawing_reopen
    || !Array.isArray(payload.chartCommands)) return
  const commands = payload.chartCommands.filter((c: any) => DRAWINGS.has(c.type))
  // Save empty checkpoints too: deleting the final drawing must not resurrect it.
  const entry = { identity, source, commands, sequenceRows: commands.some((c: any) => SEQUENCES.has(c.type)) ? rows(payload) : null }
  const entries = [...records(storage, key).filter(item => item.identity !== identity), entry].slice(-32)
  while (entries.length && JSON.stringify(entries).length > MAX_BYTES) entries.shift()
  try { storage.setItem(key, JSON.stringify(entries)) } catch { /* Storage may be disabled/full. */ }
}

export function restoreConfirmedDrawings(storage: Storage, key: string, payload: any): any | undefined {
  const identity = binding(payload)
  if (!identity || payload.drawing_only || payload.drawing_guard || payload.view_source_guard
    || payload._live_application_pending || !Array.isArray(payload.chartCommands)
    || payload.chartCommands.some((c: any) => DRAWINGS.has(c.type))) return
  const entry = records(storage, key).find(item => item.identity === identity)
  if (!entry || !TOKEN.test(entry.source ?? '') || !Array.isArray(entry.commands) || !entry.commands.length
    || entry.commands.some((c: any) => !DRAWINGS.has(c?.type) || !c.id)
    || entry.sequenceRows !== null && entry.sequenceRows !== rows(payload)) return
  return { ...payload, chartCommands: [...payload.chartCommands, ...entry.commands],
    _live_chart_session: entry.source, _live_application_pending: false, drawing_reopen: true }
}
