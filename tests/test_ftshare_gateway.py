"""Exercise the installed SDK's requests without credentials or live traffic."""
import os
from types import SimpleNamespace
from unittest.mock import patch

import ftshare
import pytest

from tools.fetch import FTSHARE_GATEWAY_BASE_URL, _ftshare_market_api


@pytest.mark.parametrize("configured,expected", [
    ("https://market.ft.tech/gateway/", FTSHARE_GATEWAY_BASE_URL),
    (FTSHARE_GATEWAY_BASE_URL, FTSHARE_GATEWAY_BASE_URL),
    ("https://custom.example.invalid/financial/", "https://custom.example.invalid/financial/"),
])
def test_client_migrates_official_gateway_without_mutating_sdk_or_custom_config(configured, expected):
    with patch("ftshare.BASE_URL", configured), patch.dict(os.environ, {"FTSHARE_API_KEY": "test-gateway-key"}), \
            patch("tools.fetch._refresh_persisted_ftshare_key"):
        client = _ftshare_market_api(timeout=3)
        assert client.base_url == expected
        assert ftshare.get_base_url() == configured
        response = SimpleNamespace(status_code=200, json=lambda: {"code": 200, "data": []})
        with patch.object(client.session, "get", return_value=response) as request:
            client.get("api/v1/market/data/stock-candlesticks", raw=True, symbol="TEST.X")
        assert request.call_count == 1
        assert request.call_args.args == (expected + "api/v1/market/data/stock-candlesticks",)
        assert request.call_args.kwargs["params"] == {"symbol": "TEST.X"}
        assert request.call_args.kwargs["headers"]["FTSHARE_API_KEY"] == "test-gateway-key"
        assert request.call_args.kwargs["timeout"] == 3


def test_anonymous_client_uses_new_gateway_without_an_empty_api_key_header():
    with patch("ftshare.BASE_URL", "https://market.ft.tech/gateway/"), \
            patch.dict(os.environ, {"FTSHARE_API_KEY": ""}), patch("tools.fetch._refresh_persisted_ftshare_key"):
        client = _ftshare_market_api(timeout=3)
        assert client.base_url == FTSHARE_GATEWAY_BASE_URL
        assert "FTSHARE_API_KEY" not in client.headers
