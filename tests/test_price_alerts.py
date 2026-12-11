import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from tools.price_alerts import (PriceAlertRequest, alert_operation, evaluate, parse_quote, manage_alerts, AlertMonitor)
from tools.lines import LineError


def create(state, **overrides):
    request = {"request_id":"one", "symbol":"600036.XSHG", "price":42, "direction":"above", **overrides}
    return alert_operation(state,"create",request=request,now=1000)[0]


def quote(price, stamp=1010, symbol="600036.XSHG"):
    return {"price":price,"as_of":stamp,"symbol":symbol,"source":"fixture_quote"}


def test_sampled_threshold_once_no_chart_and_durable_inbox():
    state = {}; create(state)
    evaluate(state,{"600036.XSHG":quote(41)},now=1010)
    assert not state.get("events")
    evaluate(state,{"600036.XSHG":quote(42)},now=1011)
    evaluate(state,{"600036.XSHG":quote(45)},now=1012)
    assert state["rules"][0]["status"] == "triggered" and len(state["events"]) == 1
    event = state["events"][0]
    assert event["as_of"] == 1010 and event["price"] == 42
    assert alert_operation(state,"claim",event_id=event["id"])[0]["claimed"]
    assert not alert_operation(state,"claim",event_id=event["id"])[0]["claimed"]
    assert alert_operation(state,"list",now=1012)[0]["monitor"]["running"]
    assert not alert_operation(state,"list",now=2000)[0]["monitor"]["running"]
    alert_operation(state,"acknowledge",event_id=event["id"],now=1015)
    assert event["read_at"] == 1015


@pytest.mark.parametrize("bad",[quote(50,0),quote(50,5000),quote(50,900),quote(50,symbol="000001.XSHG"),quote(float('nan')),quote(-1)])
def test_bad_or_old_quotes_never_trigger(bad):
    state={};create(state)
    evaluate(state,{"600036.XSHG":bad},now=1010)
    assert state["rules"][0]["status"] == "armed" and not state.get("events")
    assert state["rules"][0]["last_error"]


def test_below_and_new_rule_during_fetch_use_prospective_timestamp():
    state={};create(state,direction="below")
    evaluate(state,{"600036.XSHG":quote(41)},now=1010)
    assert len(state["events"]) == 1
    create(state,request_id="new")
    evaluate(state,{"600036.XSHG":quote(44,900)},now=1011)
    assert state["rules"][1]["status"] == "armed"


def test_idempotency_conflicts_and_deleted_rule_cannot_be_rearmed_by_lost_request():
    state={}; original=create(state)["alert"]
    assert create(state)["replayed"]
    with pytest.raises(LineError): create(state,price=43)
    alert_operation(state,"delete",alert_id=original["id"])
    with pytest.raises(LineError,match="新的请求编号"): create(state)
    with pytest.raises(LineError): create(state,request_id="bad",symbol="XXX.NOPE")


@pytest.mark.parametrize("symbol,code,identity,stamp,zone", [
    ("600036.XSHG","sh600036","600036","20261210161457","Asia/Shanghai"),
    ("00700.HK","hk00700","00700","2026/12/10 16:08:39","Asia/Hong_Kong"),
    ("AAPL.US","usAAPL","AAPL.OQ","2026-12-09 16:00:01","America/New_York")])
def test_quote_parser_uses_source_time_and_validates_full_envelope(symbol,code,identity,stamp,zone):
    fields=['']*31;fields[2]=identity;fields[3]='42.47';fields[30]=stamp
    text=f'v_{code}="'+"~".join(fields)+'";'
    result=parse_quote(symbol,text)
    assert result["price"] == 42.47 and result["exchange_timezone"] == zone
    assert 1796700000 < result["as_of"] < 1797000000
    with pytest.raises(ValueError): parse_quote(symbol,text.replace(identity,"OTHER"))
    with pytest.raises(ValueError): parse_quote(symbol,text.replace(stamp,""))


def test_multiple_process_style_updates_are_atomic_and_worker_runs_without_a_page(tmp_path,monkeypatch):
    monkeypatch.setenv("DSH_KLINE_STATE_DIR",str(tmp_path))
    monkeypatch.setattr("tools.price_alerts.fetch_quote", lambda symbol: quote(41,time.time(),symbol))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda i: manage_alerts("create",request={"request_id":f"r{i}","symbol":"600036.XSHG","price":42+i/100,"direction":"above"}),range(8)))
    assert len(manage_alerts("list")["alerts"]) == 8
    monitor=AlertMonitor(fetch=lambda symbol: quote(43,time.time()),interval=.02)
    monitor.start()
    try:
        deadline=time.monotonic()+2
        while time.monotonic()<deadline and len(manage_alerts("list")["events"])<8: time.sleep(.01)
        assert len(manage_alerts("list")["events"]) == 8
    finally:
        monitor.stop();monitor.thread.join(2)
    # Restart does not replay completed triggers and no UI/controller was ever created.
    AlertMonitor(fetch=lambda symbol: quote(44,time.time())).tick()
    assert len(manage_alerts("list")["events"]) == 8
    assert json.loads((tmp_path/'price-alerts-v1.json').read_text())["version"] == 1
    if __import__('os').name != 'nt': assert (tmp_path/'price-alerts-v1.json').stat().st_mode & 0o777 == 0o600


def test_corrupt_store_is_not_silently_replaced(tmp_path,monkeypatch):
    monkeypatch.setenv("DSH_KLINE_STATE_DIR",str(tmp_path));path=tmp_path/'price-alerts-v1.json';path.write_text('{bad')
    with pytest.raises(ValueError):manage_alerts('list')
    assert path.read_text()=='{bad'


def test_explicit_notification_test_never_impersonates_a_market_trigger_or_spams():
    state={}
    first=alert_operation(state,'test_notification',now=1000)[0]
    repeated=alert_operation(state,'test_notification',now=1001)[0]
    assert first['market_condition_triggered'] is False and first['event']['kind']=='test'
    assert repeated['replayed'] and len(state['events'])==1 and not state['rules']


@pytest.mark.parametrize("price,stamp,expected,observed", [(43,1000,True,True),(41,1000,False,False),(43,-1000,None,True)])
def test_creation_preview_distinguishes_current_from_stale_without_triggering(price,stamp,expected,observed):
    from tools.price_alerts import condition_assessment
    rule = create({})["alert"]
    result = condition_assessment(rule, quote(price,stamp), now=1010)
    assert result["condition_currently_met"] is expected
    assert result["last_observed_condition_met"] is observed
    assert result["condition_observation"]["as_of"] == stamp
    assert rule["status"] == "armed" and rule["last_quote"] is None


def test_creation_preview_persisted_without_network_under_lock_or_replay(tmp_path,monkeypatch):
    monkeypatch.setenv("DSH_KLINE_STATE_DIR",str(tmp_path))
    calls=[]
    def fetch(symbol):
        # The list transaction must be accessible while the quote is loading.
        assert len(manage_alerts("list")["alerts"]) == 1
        calls.append(symbol)
        return quote(43,time.time(),symbol)
    monkeypatch.setattr("tools.price_alerts.fetch_quote",fetch)
    request={"request_id":"preview","symbol":"600036.XSHG","price":42,"direction":"above"}
    result=manage_alerts("create",request=request)
    assert result["condition_currently_met"] is True and result["alert"]["status"]=="armed"
    replay=manage_alerts("create",request=request)
    assert replay["replayed"] and replay["condition_currently_met"] is True and len(calls)==1
    assert manage_alerts("list")["events"]==[]


def test_unavailable_preview_does_not_cancel_rule_or_disclose_fetch_error(tmp_path,monkeypatch):
    monkeypatch.setenv("DSH_KLINE_STATE_DIR",str(tmp_path))
    def fail(symbol): raise RuntimeError("private credential")
    monkeypatch.setattr("tools.price_alerts.fetch_quote",fail)
    result=manage_alerts("create",request={"request_id":"no-quote","symbol":"600036.XSHG","price":42,"direction":"above"})
    assert result["condition_currently_met"] is None and result["alert"]["status"]=="armed"
    assert "private credential" not in json.dumps(result)
