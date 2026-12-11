import { useLayoutEffect, useRef } from 'react'
import type { Sessions } from './conversation'
import { offerWorkbenchSeat } from './workbench-seat'

export function ClassicChartTab({ sessions, conversationId, visible }: { sessions: Sessions; conversationId?: string; visible: boolean }) {
  const seat = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (visible && seat.current) return offerWorkbenchSeat(sessions, conversationId, seat.current)
  }, [sessions, conversationId, visible])
  return <div ref={seat} style={{ height: '100%', minHeight: 0 }} />
}
