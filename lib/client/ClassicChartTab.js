import { jsx as _jsx } from "react/jsx-runtime";
import { useLayoutEffect, useRef } from 'react';
import { offerWorkbenchSeat } from './workbench-seat';
export function ClassicChartTab({ sessions, conversationId, visible }) {
    const seat = useRef(null);
    useLayoutEffect(() => {
        if (visible && seat.current)
            return offerWorkbenchSeat(sessions, conversationId, seat.current);
    }, [sessions, conversationId, visible]);
    return _jsx("div", { ref: seat, style: { height: '100%', minHeight: 0 } });
}
