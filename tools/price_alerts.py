"""Persistent one-shot threshold alerts, independent of a chart's lifetime.

Only fresh, timestamped quotes are evaluated. A sampled quote is not a trade
tape: touches between samples are not guaranteed. No monitoring after exit.
"""
from copy import deepcopy
from datetime import datetime
from hashlib import sha256
import json
import math
import re
import secrets
import threading
import time
from zoneinfo import ZoneInfo
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal

from tools.lines import LineError
from tools.user_state import transaction, locked_file, state_root


class PriceAlertRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_-]+$")
    symbol: str = Field(min_length=3, max_length=40)
    price: float = Field(gt=0, allow_inf_nan=False)
    direction: Literal["above", "below"]
    note: str = Field(default="", max_length=48)


STORE = "price-alerts-v1.json"


def quote_code(symbol):
    # Explicit identifiers only. No name search, suffix guessing or source switch.
    if re.fullmatch(r"\d{6}\.XSHG", symbol): return "sh" + symbol[:6], symbol[:6], "Asia/Shanghai"
    if re.fullmatch(r"\d{6}\.XSHE", symbol): return "sz" + symbol[:6], symbol[:6], "Asia/Shanghai"
    if re.fullmatch(r"\d{5}\.HK", symbol): return "hk" + symbol[:5], symbol[:5], "Asia/Hong_Kong"
    if re.fullmatch(r"[A-Z][A-Z0-9.-]{0,12}\.US", symbol): return "us" + symbol[:-3], symbol[:-3], "America/New_York"
    raise LineError("unsupported_alert_symbol", "预警需要完整 A股、港股或美股代码，如600036.XSHG、00700.HK、AAPL.US。")


def parse_quote(symbol, text):
    code, identity, zone = quote_code(symbol)
    match = re.fullmatch(r'\s*v_' + re.escape(code) + r'="([^"\r\n]*)";?\s*', text or "")
    if not match: raise ValueError("quote envelope mismatch")
    fields = match[1].split("~")
    if len(fields) < 31: raise ValueError("incomplete quote")
    actual = fields[2]
    # Tencent qualifies US exchange suffixes (.OQ/.N); never strip an arbitrary suffix.
    if actual not in {identity, identity + ".OQ", identity + ".N", identity + ".O"}:
        raise ValueError("quote identity mismatch")
    price = float(fields[3])
    if not math.isfinite(price) or price <= 0: raise ValueError("invalid quote price")
    patterns = ("%Y%m%d%H%M%S", "%Y/%m/%d %H:%M:%S", "%Y-%m-%d %H:%M:%S")
    stamp = None
    for pattern in patterns:
        try: stamp = datetime.strptime(fields[30], pattern).replace(tzinfo=ZoneInfo(zone)).timestamp(); break
        except ValueError: pass
    if stamp is None: raise ValueError("missing source time")
    return {"symbol": symbol, "price": price, "as_of": stamp, "source": "tencent_free_quote", "exchange_timezone": zone}


def fetch_quote(symbol):
    from tools.free_sources import _http_get_text
    code, _, _ = quote_code(symbol)
    return parse_quote(symbol, _http_get_text("https://qt.gtimg.cn/q=" + code))


def alert_operation(state, action, *, request=None, alert_id=None, event_id=None, now=None):
    now = time.time() if now is None else now
    rules, events = state.setdefault("rules", []), state.setdefault("events", [])
    if action == "list":
        heartbeat = state.get("worker_seen_at", 0)
        return {"ok": True, "alerts": deepcopy(rules), "events": deepcopy(events),
                "monitor": {"running": now - heartbeat < 150, "last_check": state.get("last_check"),
                    "interval_seconds": 60, "scope": "service_running_panel_may_be_closed",
                    "quote_source": "tencent_free_quote", "max_quote_age_seconds": 1200,
                    "semantics": "one_shot_sampled_threshold_not_guaranteed_intrabar_touch"}}, False
    if action == "create":
        request = PriceAlertRequest.model_validate(request)
        quote_code(request.symbol)
        data = request.model_dump()
        signature = sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()
        identifier = sha256(request.request_id.encode()).hexdigest()[:24]
        existing = next((rule for rule in rules if rule["id"] == identifier), None)
        tombstone = state.setdefault("requests", {}).get(identifier)
        if existing:
            if existing["signature"] != signature: raise LineError("request_conflict", "此预警请求编号已用于不同条件，请使用新的编号。")
            return {"ok": True, "alert": deepcopy(existing), "replayed": True}, False
        if tombstone:
            raise LineError("alert_request_already_used", "原预警已删除或完成，未重新启用；创建新预警请使用新的请求编号。")
        duplicate = next((rule for rule in rules if rule["status"] == "armed" and
                          (rule["symbol"], rule["direction"], rule["price"]) == (request.symbol, request.direction, request.price)), None)
        if duplicate:
            return {"ok": True, "alert": deepcopy(duplicate), "duplicate_condition": True}, False
        if len(rules) >= 32: raise LineError("alert_capacity", "最多保存32条预警，请先删除已完成的预警。")
        if len(state["requests"]) >= 4096: raise LineError("alert_request_capacity", "预警历史编号已达上限，请导出记录后联系维护者。")
        rule = {**data, "id": identifier, "signature": signature, "created_at": now, "status": "armed",
                "last_quote": None, "last_check": None, "last_error": None}
        rules.append(rule)
        state["requests"][identifier] = signature
        return {"ok": True, "alert": deepcopy(rule), "activation": "first_fresh_quote_meeting_condition"}, True
    if action == "delete":
        previous = len(rules)
        rules[:] = [rule for rule in rules if rule["id"] != alert_id]
        return {"ok": True, "removed": len(rules) != previous}, len(rules) != previous
    if action == "test_notification":
        recent = next((event for event in reversed(events) if event.get("kind") == "test" and now - event["triggered_at"] < 60), None)
        if recent: return {"ok": True, "event": deepcopy(recent), "replayed": True}, False
        event = {"id": secrets.token_hex(12), "kind": "test", "symbol": "", "price": 0, "threshold": 0,
                 "direction": "", "as_of": now, "source": "local_test", "triggered_at": now,
                 "delivery": "pending", "read_at": None}
        events.append(event); state["events"] = events[-100:]
        return {"ok": True, "event": deepcopy(event), "market_condition_triggered": False}, True
    event = next((event for event in events if event["id"] == event_id), None)
    if action == "claim":
        if event is None or event.get("delivery") != "pending": return {"ok": True, "claimed": False}, False
        event["delivery"] = "claimed"
        return {"ok": True, "claimed": True, "event": deepcopy(event)}, True
    if action == "acknowledge":
        if event is None: return {"ok": True, "acknowledged": False}, False
        event["read_at"] = now
        return {"ok": True, "acknowledged": True}, True
    raise LineError("invalid_alert_action", "不支持的预警操作。")


def condition_assessment(rule, quote, *, now):
    """Creation preview only; it never evaluates/consumes the one-shot rule."""
    result = {"condition_currently_met": None, "last_observed_condition_met": None,
              "condition_observation": None,
              "activation_notice": "条件无需先穿越；后续首个满足条件的新鲜报价即可触发。当前报价暂不可用。"}
    if not isinstance(quote, dict) or quote.get("symbol") != rule["symbol"]:
        return result
    price, stamp = quote.get("price"), quote.get("as_of")
    if not (type(price) in (int, float) and math.isfinite(price) and price > 0 and
            type(stamp) in (int, float) and math.isfinite(stamp) and stamp <= now + 60):
        return result
    met = price >= rule["price"] if rule["direction"] == "above" else price <= rule["price"]
    fresh = now - stamp <= 1200
    result.update(last_observed_condition_met=met,
                  condition_currently_met=met if fresh else None,
                  condition_observation={**{key: quote.get(key) for key in ("price", "as_of", "source", "exchange_timezone")},
                                         "fresh": fresh})
    if met:
        result["activation_notice"] = ("最新有效报价已满足条件；后续首次有效采样仍满足时即可触发，不要求先穿越。" if fresh else
                                       "最近报价已满足条件，但已过期；后续首个满足条件的新鲜报价即可触发，不要求先穿越。")
    else:
        result["activation_notice"] = "最近报价未满足条件；后续首个满足条件的新鲜报价即可触发，不要求先穿越。"
    return result


def manage_alerts(action, **kwargs):
    result = transaction(STORE, lambda state: alert_operation(state, action, **kwargs))
    if action != "create":
        return result
    rule = result["alert"]
    if result.get("replayed") or result.get("duplicate_condition"):
        observation = rule.get("last_observation") or (rule.get("activation_assessment") or {}).get("condition_observation")
        quote = {**observation, "symbol": rule["symbol"]} if observation else None
        return {**result, **condition_assessment(rule, quote, now=time.time())}
    # Quote I/O must not hold the store lock or bypass the monitor's trigger guards.
    try:
        quote = fetch_quote(rule["symbol"])
    except Exception:
        quote = None
    assessment = condition_assessment(rule, quote, now=time.time())
    def record(state):
        current = next((item for item in state.get("rules", []) if item["id"] == rule["id"]), None)
        if current is None:
            return {**result, **assessment}, False
        current["activation_assessment"] = assessment
        return {**result, "alert": deepcopy(current), **assessment}, True
    return transaction(STORE, record)


def evaluate(state, quotes, *, now, errors=None):
    """Pure deterministic evaluation under the file lock; creates each event once."""
    state.update(worker_seen_at=now, last_check=now)
    for rule in state.get("rules", []):
        if rule["status"] != "armed": continue
        rule["last_check"] = now
        quote = quotes.get(rule["symbol"])
        if not quote or quote.get("symbol") != rule["symbol"]:
            rule["last_error"] = (errors or {}).get(rule["symbol"], "quote_unavailable")
            continue
        stamp, price = quote.get("as_of"), quote.get("price")
        if type(stamp) in (int, float) and math.isfinite(stamp) and type(price) in (int, float) and math.isfinite(price) and price > 0:
            rule["last_observation"] = {key: quote.get(key) for key in ("symbol", "price", "as_of", "source", "exchange_timezone")}
        if type(stamp) not in (int, float) or not math.isfinite(stamp) or not -60 <= now - stamp <= 1200:
            rule["last_error"] = "quote_stale_or_future"
            continue
        if type(price) not in (int, float) or not math.isfinite(price) or price <= 0:
            rule["last_error"] = "invalid_quote"
            continue
        rule.update(last_quote=deepcopy(quote), last_error=None)
        # Alert creation is prospective; an older close is never a new trigger.
        if stamp < rule["created_at"] - 60:
            rule["last_error"] = "quote_predates_alert"
            continue
        if (price >= rule["price"] if rule["direction"] == "above" else price <= rule["price"]):
            rule.update(status="triggered", triggered_at=now)
            event = {"id": rule["id"], "alert_id": rule["id"], "symbol": rule["symbol"],
                     "price": price, "threshold": rule["price"], "direction": rule["direction"],
                     "note": rule["note"], "as_of": stamp, "source": quote["source"],
                     "triggered_at": now, "delivery": "pending", "read_at": None}
            state.setdefault("events", []).append(event)
            state["events"] = state["events"][-100:]
    return None, True


class AlertMonitor:
    def __init__(self, fetch=fetch_quote, interval=60):
        self.fetch, self.interval = fetch, interval
        self.stop_event = threading.Event()
        self.thread = threading.Thread(target=self.run, name="kline-price-alerts", daemon=True)

    def start(self): self.thread.start()
    def stop(self): self.stop_event.set()

    def tick(self):
        rules = manage_alerts("list")["alerts"]
        quotes, errors = {}, {}
        for symbol in dict.fromkeys(rule["symbol"] for rule in rules if rule["status"] == "armed"):
            if self.stop_event.is_set(): return
            try: quotes[symbol] = self.fetch(symbol)
            except Exception: errors[symbol] = "quote_unavailable_check_network_or_symbol"
        transaction(STORE, lambda state: evaluate(state, quotes, now=time.time(), errors=errors))

    def run(self):
        while not self.stop_event.is_set():
            try:
                # One monitor for the user, even with several MCP processes.
                with locked_file(state_root() / "price-alert-monitor.lock", blocking=False):
                    while not self.stop_event.is_set():
                        self.tick()
                        self.stop_event.wait(self.interval)
            except (OSError, ValueError):
                self.stop_event.wait(self.interval)
