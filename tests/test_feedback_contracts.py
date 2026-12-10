import asyncio
from datetime import datetime
import json
import math
from unittest.mock import Mock
from zoneinfo import ZoneInfo

import pytest
import server
from core.result_pages import paged_result, read_data_page
from core.symbol_identity import resolve_identity
from tools import fetch
from tools.nine_count import compact_nine_count, nine_count


@pytest.mark.parametrize("host", ["dsh", "codex"])
def test_invalid_explicit_identifier_never_searches_or_fetches_a_different_symbol(monkeypatch, host):
    import codex_runtime.analysis as codex
    search = Mock(return_value={"results": [{"symbol": "XXX.US", "name": "Fixture"}]})
    if host == "dsh":
        monkeypatch.setattr(server, "search_symbol_directory", search)
        target = server._resolve_symbol_input
    else:
        monkeypatch.setattr(codex, "search_symbols", search)
        target = codex.resolve_symbol
    symbol, _, error = target("XXX.NOPE")
    assert symbol is None and error["error"] == "invalid_symbol"
    search.assert_not_called()
    provider = Mock(side_effect=AssertionError("invalid identity must not reach any provider"))
    monkeypatch.setattr(fetch, "_fetch_candles_provider", provider)
    assert not fetch.fetch_candles("XXX.NOPE")["ok"]
    provider.assert_not_called()


def test_explicit_alias_and_missing_directory_keep_exact_identity_and_ambiguous_names_stop():
    search = lambda *args, **kwargs: {"results": [{"symbol": "XXX.US", "name": "Wrong suggestion"}]}
    assert resolve_identity("AAPL.US", search=search, canonicalize=fetch._canonical_market_symbol) == ("AAPL.US", None, None)
    assert resolve_identity("600519.SH", search=search, canonicalize=fetch._canonical_market_symbol) == ("600519.XSHG", None, None)
    search = lambda *args, **kwargs: {"results": [{"symbol": "603001.XSHG"}, {"symbol": "00603.HK"}]}
    assert resolve_identity("603", search=search, canonicalize=fetch._canonical_market_symbol)[2]["error"] == "ambiguous_symbol"


def test_provider_identity_mismatch_and_explicit_not_found_never_become_successful_fallback(monkeypatch):
    monkeypatch.setattr(fetch, "_fetch_candles_provider", lambda *args, **kwargs: {"ok": True, "symbol": "OTHER.US", "rows": []})
    assert fetch.fetch_candles("AAPL.US")["error"] == "symbol_identity_mismatch"


def test_market_filter_prefix_order_and_search_text_honor_limit(monkeypatch):
    items = [{"symbol": "00603.HK", "name": "CHINA OIL & GAS"}] + [
        {"symbol": f"60300{i}.XSHG", "name": ("*ST" if i % 2 else "普通") + str(i)} for i in range(9)]
    monkeypatch.setattr(fetch, "_read_symbol_directory_cache", lambda: {"items": items})
    fetch._symbol_search_cache.clear()
    result = fetch.search_symbols("603", limit=8)
    assert len(result["results"]) == 8
    assert all(item["symbol"].startswith("603") for item in result["results"])
    hk = fetch.search_symbols("603", market="HK")
    assert [item["symbol"] for item in hk["results"]] == ["00603.HK"]
    text = asyncio.run(server.search_symbols_tool("603", limit=8)).content[0].text
    assert len(json.loads(text)["results"]) == 8


def test_pagination_is_immutable_complete_and_does_not_fetch():
    original = {"ok": True, "rows": [{"close": i} for i in range(123)]}
    projected = paged_result(original)
    assert len(projected["rows"]) == 50
    reference = projected["result_pagination"]["data_result_ref"]
    original["rows"][50]["close"] = -1
    remainder = read_data_page(reference, "rows", offset=50, limit=200)
    assert remainder["returned"] == 73 and remainder["items"][0]["close"] == 50
    assert remainder["total"] == 123 and not remainder["has_more"]
    assert not read_data_page(reference, "rows", limit=201)["ok"]
    assert not read_data_page(reference, "not_a_field")["ok"]
    assert not read_data_page("unknown", "rows")["ok"]


@pytest.mark.parametrize("name,fixture,kwargs", [
    ("market_pulse", {"ok": True, "market_pulse": {"hot_sectors": [{"name": "测试", "change": 3.5}]}}, {}),
    ("market_board_detail", {"ok": True, "market_board": {"name": "测试", "history": [{"value": 7}]}}, {"name": "测试"}),
    ("security_intelligence", {"ok": True, "symbol": "600036.XSHG", "security_intelligence": {"flows": [{"net": 123}]}}, {"symbol": "600036.XSHG"}),
])
def test_market_tools_deliver_actual_values_to_text_only_hosts(monkeypatch, name, fixture, kwargs):
    backend = {"market_pulse": "fetch_market_pulse", "market_board_detail": "fetch_market_board_detail", "security_intelligence": "fetch_security_intelligence"}[name]
    monkeypatch.setattr(server, backend, lambda *a, **k: fixture)
    monkeypatch.setattr(server, "_resolve_symbol_input", lambda value: (value, None, None))
    result = asyncio.run(getattr(server, name)(**kwargs))
    assert json.loads(result.content[0].text) == result.structuredContent == fixture


def test_raw_candles_and_calculations_return_numbers_in_text(monkeypatch):
    rows = [{"time": 1700000000 + i * 86400, "open": 10, "high": 12, "low": 8, "close": 10 + math.sin(i), "volume": 100} for i in range(20)]
    monkeypatch.setattr(server, "fetch_candles", lambda *a, **k: {"ok": True, "symbol": "AAPL.US", "rows": rows})
    monkeypatch.setattr(server, "_resolve_symbol_input", lambda value: (value, None, None))
    raw = asyncio.run(server.fetch_candles_tool("AAPL.US", limit=20))
    assert json.loads(raw.content[0].text)["rows"] == rows
    metrics = asyncio.run(server.calc_metrics(rows, metrics=["rsi"]))
    assert json.loads(metrics.content[0].text)["rsi"]["last"]["value"] is not None


def test_nine_count_compact_summary_keeps_full_marks_available_without_affecting_drawing_material():
    rows = [{"time": 1700000000+i*86400, "open":100, "high":112, "low":88,
             "close":100+10*math.sin(i/7), "volume":100} for i in range(400)]
    full = nine_count(rows, symbol="AAPL.US", provider="fixture", display_bars=120)
    compact = compact_nine_count(full)
    assert "marks" not in compact and len(compact["latest_sequence"]) <= 9
    assert len(compact["last_completed_sequence"]) == 9
    reference = compact["result_pagination"]["data_result_ref"]
    assert read_data_page(reference, "marks", limit=200)["items"] == full["marks"]
    assert len(full["marks"]) <= 120


def test_timestamp_metadata_reports_midnight_without_moving_existing_anchors(monkeypatch):
    stamp = int(datetime(2026,12,9,tzinfo=ZoneInfo("Asia/Hong_Kong")).timestamp())
    monkeypatch.setattr(fetch, "_fetch_candles_provider", lambda *a, **k: {
        "ok":True,"symbol":"00700.HK","rows":[{"time":stamp}],"source":"fixture","status":"closed"})
    result = fetch.fetch_candles("00700.HK")
    assert result["rows"][0]["time"] == stamp
    assert result["bar_time_convention"] == "session_date_at_midnight_local"
    assert result["trading_date"] == "2026-12-09"


def test_intelligence_availability_never_implies_today_and_each_record_keeps_its_date():
    dated = [{"date":"20250826", "net_inflow":100}]
    section = fetch._intelligence_section_state(dated, [])
    assert section["state"] == "available"
    assert section["data_freshness"]["freshness"] == "historical"
    assert section["data_freshness"]["as_of"] == "2025-08-26"
    assert fetch._intelligence_items(dated)[0]["as_of"] == "2025-08-26"
    mixed = fetch._intelligence_section_state([*dated, {"trade_date":"20261209"}], [])
    assert mixed["data_freshness"]["freshness"] == "mixed_dates"
    unknown = fetch._intelligence_section_state([{"net_inflow":100}], [])
    assert unknown["data_freshness"]["as_of"] is None
