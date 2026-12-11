import asyncio
import json
import math
import threading
import time

import pytest
from pydantic import ValidationError

from tools.scan import ScanRequest, scan_symbols


def candles(count=80):
    return [{"time": (1700000000 + i * 86400) * 1000, "open": 100 + i / 10,
             "high": 103 + i / 10, "low": 97 + i / 10, "close": 100 + i / 10 + math.sin(i),
             "volume": 1000 + i} for i in range(count)]


def fetched(symbol, **kwargs):
    return {"ok": True, "symbol": symbol, "rows": candles(kwargs["limit"]), "adjust": kwargs["adjust"],
            "source": "fixture", "status": "closed", "as_of": "2026-12-09", "freshness": "closed"}


def resolve(symbol):
    return symbol, "测试", None


def test_scan_deduplicates_aliases_and_preserves_order_and_input_mapping():
    calls = []
    def fetch(symbol, **kwargs):
        calls.append(symbol)
        if symbol == "BAD.US": return {"ok": False, "error": "symbol_not_found", "message": "不存在"}
        return fetched(symbol, **kwargs)
    result = scan_symbols(ScanRequest(symbols=["600519.SH", "BAD.US", "600519.XSHG", "AAPL.US"]), fetch=fetch, resolve=resolve)
    assert result["unique_count"] == 3 and result["duplicate_count"] == 1
    assert result["partial"] and result["success_count"] == 2 and result["failure_count"] == 1
    assert result["results"][0]["input_indices"] == [0, 2]
    assert [r["symbol"] for r in result["results"]] == ["600519.XSHG", "BAD.US", "AAPL.US"]
    assert result["results"][1]["error"] == "symbol_not_found"
    assert len(calls) == 3 and result["chart_changed"] is False
    assert all("chart_session" not in item and "chart" not in item for item in result["results"])


def test_compact_scan_uses_chart_formulas_and_discloses_effective_adjustment():
    from server import _indicator_last
    def fetch(symbol, **kwargs):
        return {**fetched(symbol, **kwargs), "adjust": "none"}
    result = scan_symbols(ScanRequest(symbols=["AAPL.US"], adjust="forward"), fetch=fetch, resolve=resolve)
    item = result["results"][0]
    expected = _indicator_last(candles(), ["ma"], ma_periods=[5, 10, 20, 30, 60], rsi_period=14,
                               boll_period=20, boll_std=2, atr_period=14, volume_ma=20)
    assert item["indicator_last"] == expected
    assert set(item["metrics"]["rsi"]) == {"period", "last"}
    assert item["adjust"] == "none" and "requested_adjustment_not_applied" in item["warnings"]
    assert item["status"] == "closed" and item["as_of"] == "2026-12-09"


def test_scan_reports_missing_history_and_empty_metrics_dont_compute_everything():
    item = scan_symbols(ScanRequest(symbols=["AAPL.US"], limit=5, metrics=[]), fetch=fetched, resolve=resolve)["results"][0]
    assert item["metrics"] == {}
    assert "ma60" in item["warnings"][0]
    assert "ma60" not in item["indicator_last"]["ma"]


def test_compact_50_inputs_preserve_numbers_fallback_errors_and_mapping():
    symbols = [f"X{n}.US" for n in range(48)] + ["BAD.US", "X0.US"]
    def fetch(symbol, **kwargs):
        if symbol == "BAD.US": return {"ok": False, "error": "no_data", "message": "no candles"}
        return {**fetched(symbol, **kwargs), "fallback_from": "ftshare", "fallback_reason": "unavailable"}
    def run(compact):
        return scan_symbols(ScanRequest(symbols=symbols, compact=compact, ma_periods=[5, 20]), fetch=fetch, resolve=resolve)
    full, brief = run(False), run(True)
    assert brief["results"][0]["input_indices"] == [0, 49]
    assert brief["results"][-1] == full["results"][-1] and not brief["results"][-1]["ok"]
    for row, expected in zip(brief["results"][:-1], full["results"][:-1]):
        assert row["ma"] == expected["indicator_last"]["ma"] and row["rsi"] == expected["inspection"]["rsi"]
        assert row["close"] == expected["latest"]["close"] and row["fallback_from"] == "ftshare"
    assert len(json.dumps(brief)) < len(json.dumps(full)) * .6


def test_small_scan_pages_return_full_global_mapping_without_refetch():
    from core.result_pages import read_data_page
    symbols = ["A.US", "B.US", "A.US", "A.US", "C.US"]
    seen = []
    def fetch(symbol, **kwargs):
        seen.append(symbol)
        return {**fetched(symbol, **kwargs), "source": "fallback" if symbol == "C.US" else "fixture"}
    report = scan_symbols(ScanRequest(symbols=symbols, compact=True, page_size=1), fetch=fetch, resolve=resolve)
    assert len(report["results"]) == 1 and report["results"][0]["input_indices"] == [0, 2, 3]
    meta = report["result_pagination"]
    assert meta["arrays"] == [{"path": "results", "total": 3, "returned": 1}]
    page = read_data_page(meta["data_result_ref"], "results", offset=1, limit=2)
    assert [r["symbol"] for r in page["items"]] == ["B.US", "C.US"]
    assert page["shared_success_metadata"] == report["shared_success_metadata"]
    assert "time" in page["shared_success_metadata"] and "source" not in page["shared_success_metadata"]
    assert [r["source"] for r in page["items"]] == ["fixture", "fallback"]
    assert all("time" not in row for row in page["items"])
    assert sorted(seen) == ["A.US", "B.US", "C.US"]


def test_scan_bounds_concurrency_and_keeps_order_when_requests_finish_out_of_order():
    lock, current, peak = threading.Lock(), 0, 0
    def fetch(symbol, **kwargs):
        nonlocal current, peak
        with lock:
            current += 1
            peak = max(peak, current)
        try:
            time.sleep(0.03 if symbol == "A.US" else 0.005)
            return fetched(symbol, **kwargs)
        finally:
            with lock: current -= 1
    result = scan_symbols(ScanRequest(symbols=[f"{s}.US" for s in "ABCDEF"], concurrency=2), fetch=fetch, resolve=resolve)
    assert peak == 2
    assert [r["symbol"] for r in result["results"]] == [f"{s}.US" for s in "ABCDEF"]


@pytest.mark.parametrize("kwargs", [{"symbols": []}, {"symbols": ["A.US"] * 51}, {"symbols": ["A.US"], "concurrency": 5},
                                    {"symbols": ["A.US"], "metrics": ["ma_cross"]}])
def test_scan_rejects_unbounded_or_event_history_requests(kwargs):
    with pytest.raises(ValidationError): ScanRequest(**kwargs)


def test_watchlist_text_contains_all_groups_and_memberships_without_reading_user_files(monkeypatch):
    import server
    state = {"revision": 3, "groups": [{"id": "default", "name": "默认"}, {"id": "etf", "name": "ETF"}],
             "items": [{"symbol": "510300.XSHG", "name": "沪深300ETF", "groupId": g} for g in ("default", "etf")]}
    monkeypatch.setattr(server, "get_watchlist_state", lambda: state)
    result = asyncio.run(server.get_watchlist())
    assert json.loads(result.content[0].text) == result.structuredContent == {"ok": True, "watchlist": state}


def test_scan_mcp_adapters_never_publish_or_attach_charts(monkeypatch):
    import server
    import codex_server
    def forbidden(*args, **kwargs): raise AssertionError("scan must not create a chart")
    monkeypatch.setattr(server, "publish_chart", forbidden)
    monkeypatch.setattr(codex_server, "_attach_chart", forbidden)
    for module, resolver in ((server, "_resolve_symbol_input"), (codex_server, "resolve_symbol")):
        monkeypatch.setattr(module, "fetch_candles", fetched)
        monkeypatch.setattr(module, resolver, resolve)
    request = ScanRequest(symbols=["AAPL.US", "600519.SH"])
    dsh = asyncio.run(server.scan_kline(request))
    codex = asyncio.run(codex_server.scan_kline_tool(request))
    assert json.loads(dsh.content[0].text) == dsh.structuredContent == codex.structuredContent
    assert not codex.meta


def test_scan_exception_does_not_echo_internal_credentials():
    def fail(*args, **kwargs): raise RuntimeError("Authorization: private-token")
    result = scan_symbols(ScanRequest(symbols=["AAPL.US"]), fetch=fail, resolve=resolve)
    assert not result["ok"] and result["failure_count"] == 1
    assert "private-token" not in json.dumps(result)


def test_inspection_conditions_are_explicit_and_do_not_treat_null_as_zero():
    from tools.scan import inspection_signals
    ma={f'ma{p}':v for p,v in zip((5,10,20,30,60),(9,8,7,6,5))}
    assert inspection_signals(10,ma,71)['trend']=='bullish_alignment'
    assert inspection_signals(4,ma,29)['trend']=='below_all'
    assert inspection_signals(5,ma,None)['position']=='at_ma60'
    assert inspection_signals(5,{},None)['trend']=='insufficient_history'
    assert inspection_signals(10,ma,70)['temperature']=='neutral'


def test_small_indicator_windows_report_required_bars_instead_of_silent_null():
    from tools.calc import run_calc_metrics
    result=run_calc_metrics(candles(3),metrics=['rsi','atr','bollinger'])
    assert result['rsi']['last'] is None
    assert {w['indicator']:w['required_bars'] for w in result['warnings']}=={'rsi':15,'atr':15,'bollinger':20}
    assert all(w['actual_bars']==3 for w in result['warnings'])


def test_inspection_extracts_timestamped_rsi_value_from_the_actual_calculator_contract():
    result=scan_symbols(ScanRequest(symbols=['600036.XSHG']),fetch=fetched,resolve=resolve)['results'][0]
    assert result['inspection']['rsi']==result['metrics']['rsi']['last']['value']
    assert result['inspection']['temperature']!='unknown'


@pytest.mark.parametrize("limit,periods", [(60,[20]), (160,[20,60]), (500,[20,60,120])])
def test_inspection_fixed_mas_are_independent_of_caller_requested_periods(limit, periods):
    item = scan_symbols(ScanRequest(symbols=["600036.XSHG"], limit=limit, ma_periods=periods), fetch=fetched, resolve=resolve)["results"][0]
    assert item["ok"] and item["inspection"]["trend"] not in {"insufficient_history", "unavailable"}
    assert set(item["indicator_last"]["ma"]) == {f"ma{p}" for p in periods}
    requirement = item["inspection"]["trend_requirement"]
    assert requirement == {"required_bars":60, "available_bars":limit, "ma_periods":[5,10,20,30,60], "missing_periods":[], "reason":"ready"}


def test_inspection_actual_available_bars_and_no_ma_output_still_use_fixed_rule():
    def short(symbol, **kwargs):
        return {**fetched(symbol, **kwargs), "rows":candles(59)}
    item = scan_symbols(ScanRequest(symbols=["600036.XSHG"], limit=500, ma_periods=[20]), fetch=short, resolve=resolve)["results"][0]
    assert item["inspection"]["trend"] == "insufficient_history"
    assert item["inspection"]["trend_requirement"]["available_bars"] == 59
    assert item["inspection"]["trend_requirement"]["missing_periods"] == [60]
    item = scan_symbols(ScanRequest(symbols=["600036.XSHG"], indicators=[], metrics=[]), fetch=fetched, resolve=resolve)["results"][0]
    assert item["indicator_last"] == {} and item["inspection"]["trend"] not in {"insufficient_history", "unavailable"}


def test_first_candle_request_loads_saved_credential_before_source_selection(tmp_path,monkeypatch):
    import tools.fetch as provider
    credential=tmp_path/"credential.json"
    credential.write_text(json.dumps({"version":1,"api_key":"fixture-key-one"}))
    credential.chmod(0o600)
    monkeypatch.setenv("FTSHARE_API_KEY_FILE",str(credential))
    # Register restoration even when the process originally had no key.
    monkeypatch.setenv("FTSHARE_API_KEY", "")
    monkeypatch.delenv("FTSHARE_API_KEY")
    monkeypatch.delenv("FT_KLINE_CODEX_MEMORY_ONLY",raising=False)
    monkeypatch.setattr(provider,"_FTSHARE_RUNTIME_CREDENTIAL_SOURCE",None)
    monkeypatch.setattr(provider,"_FTSHARE_RUNTIME_FILE_KEY",None)
    seen=[]
    def fetch(symbol,**kwargs):
        import os
        seen.append((provider._ftshare_credential_source(),os.environ.get("FTSHARE_API_KEY")))
        return {"ok":False,"error":"fixture_stop_before_network"}
    monkeypatch.setattr(provider,"_fetch_candles_provider",fetch)
    provider.fetch_candles("600036.XSHG")
    credential.write_text(json.dumps({"version":1,"api_key":"fixture-key-two"}))
    provider.fetch_candles("600036.XSHG")
    assert seen == [("external_file","fixture-key-one"),("external_file","fixture-key-two")]
