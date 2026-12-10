import { klineTabTitle, KLINE_TAB_TITLE_ZH } from "./sidebar-integration.js";
export function startPriceAlertNotices(options) {
    let stopped = false, busy = false;
    const shown = new Set();
    async function poll() {
        if (stopped || busy)
            return;
        busy = true;
        try {
            for (const event of await options.read()) {
                if (stopped)
                    return;
                if (event.read_at || shown.has(event.id))
                    continue;
                const native = event.delivery === 'pending' ? await options.claim(event.id) : false;
                if (stopped)
                    return;
                shown.add(event.id);
                options.show(event, native);
            }
        }
        catch { /* Retained events remain available after a temporary backend outage. */ }
        finally {
            busy = false;
        }
    }
    const timer = setInterval(() => { void poll(); }, options.intervalMs ?? 15000);
    void poll();
    return { poll, stop() { stopped = true; clearInterval(timer); shown.clear(); } };
}
export function installPriceAlertNotices() {
    const host = document.createElement('aside');
    host.setAttribute('aria-label', '价格预警 / Price alerts');
    host.style.cssText = 'position:fixed;bottom:20px;left:20px;z-index:2147483000;max-width:min(390px,calc(100vw - 40px));display:grid;gap:8px;';
    document.body.appendChild(host);
    async function action(action, extra = {}) {
        const response = await fetch('/dsh-kline/api/tools/price_alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
        if (!response.ok)
            throw new Error('alert service unavailable');
        const envelope = await response.json();
        const value = envelope.structuredContent ?? envelope;
        if (!value.ok)
            throw new Error('alert request not accepted');
        return value;
    }
    const controller = startPriceAlertNotices({
        read: async () => (await action('list')).events,
        claim: async (id) => (await action('claim', { event_id: id })).claimed === true,
        show: (event, native) => {
            const relation = event.direction === 'above' ? '≥' : '≤';
            const brand = klineTabTitle();
            const zh = brand === KLINE_TAB_TITLE_ZH;
            const title = brand + (zh ? '：' : ': ') + (event.kind === 'test' ? (zh ? '通知测试' : 'Notification test') : `${event.symbol} ${relation} ${event.threshold}`);
            const time = new Date(event.as_of * 1000).toLocaleString(undefined, { timeZone: 'Asia/Shanghai', hour12: false });
            const body = event.kind === 'test' ? `${zh ? '这是本地通知测试，不表示行情触发。' : 'Local test. No market condition triggered.'} ${time} (UTC+8)` : `${event.price} · ${time} (UTC+8) · ${event.source}`;
            if (native && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                try {
                    new Notification(title, { body, tag: `kline-price-${event.id}` });
                }
                catch { /* In-app notice remains visible. */ }
            }
            const card = document.createElement('section');
            card.setAttribute('role', 'status');
            card.style.cssText = 'padding:14px 16px;background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#20242b);border:1px solid var(--dsw-alias-border-l2,#ddd);border-left:3px solid #ff6b00;border-radius:8px;font:13px/1.6 system-ui;';
            const heading = document.createElement('strong');
            heading.textContent = title;
            const detail = document.createElement('div');
            detail.textContent = body;
            const dismiss = document.createElement('button');
            dismiss.type = 'button';
            dismiss.textContent = '已读 / Dismiss';
            dismiss.style.cssText = 'color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:2px 8px;margin-top:8px;cursor:pointer;';
            dismiss.onclick = () => { void action('acknowledge', { event_id: event.id }).then(() => card.remove()).catch(() => { dismiss.textContent = '重试 / Retry'; }); };
            card.append(heading, detail, dismiss);
            host.appendChild(card);
            // The inbox retains older notices, so the host never fills with toasts.
            while (host.children.length > 3)
                host.firstElementChild?.remove();
        },
    });
    return () => { controller.stop(); host.remove(); };
}
