import unittest
from unittest.mock import patch

from tools.fetch import fetch_candles


class FtshareKeyGuidanceTests(unittest.TestCase):
    def test_anonymous_stock_failure_exposes_only_key_presence(self):
        with patch("tools.fetch._fetch_candles_ftshare", return_value={
            "ok": False, "error": "rate_limited", "error_code": "rate_limited",
            "message": "Too many requests", "source": "ftshare",
        }), patch("tools.fetch._free_index_candles_result", return_value=None), patch(
            "tools.fetch._free_stock_candles_result", return_value=None
        ), patch(
            "tools.fetch._ftshare_credential_source", return_value="none"
        ):
            result = fetch_candles("600519.XSHG")
        self.assertFalse(result["ok"])
        self.assertIs(result["ftshare_key_configured"], False)
        self.assertNotIn("credential_source", result)

    def test_configured_rate_limit_is_not_reported_as_missing_key(self):
        with patch("tools.fetch._fetch_candles_ftshare", return_value={
            "ok": False, "error": "rate_limited", "error_code": "rate_limited",
            "message": "Too many requests", "source": "ftshare",
        }), patch("tools.fetch._free_index_candles_result", return_value=None), patch(
            "tools.fetch._free_stock_candles_result", return_value=None
        ), patch(
            "tools.fetch._ftshare_credential_source", return_value="plugin_store"
        ):
            result = fetch_candles("600519.XSHG")
        self.assertIs(result["ftshare_key_configured"], True)

    def test_index_provider_outage_is_not_a_key_error(self):
        for credential, interval, expected in [
            ("none", "day", "free_index_unavailable"),
            ("plugin_store", "day", "auth_required"),
            ("none", "minute", "auth_required"),
        ]:
            with self.subTest(credential=credential, interval=interval), patch(
                "tools.fetch._fetch_candles_ftshare", return_value={
                    "ok": False, "error": "auth_required", "error_code": "auth_required",
                    "message": "key rejected", "source": "ftshare",
                }
            ), patch("tools.fetch._free_index_candles_result", return_value=None), patch(
                "tools.fetch._ftshare_credential_source", return_value=credential
            ):
                result = fetch_candles("000001.XSHG", interval=interval)
                self.assertFalse(result["ok"])
                self.assertEqual(result["error"], expected)
                if credential == "none" and interval == "day":
                    self.assertEqual(result["upstream_error_code"], "auth_required")
                    self.assertEqual(result["attempted_sources"], ["eastmoney_free", "tencent_free", "ftshare"])
                    self.assertFalse(result["ftshare_key_configured"])

    def test_keyless_index_uses_its_free_source_before_ftshare(self):
        with patch("tools.fetch._fetch_candles_ftshare") as primary, patch(
            "tools.fetch._free_index_candles_result", return_value={
            "ok": True, "source": "tencent_free", "rows": [{"time": 1}],
        }), patch("tools.fetch._ftshare_credential_source", return_value="none"):
            result = fetch_candles("000300.XSHG")
        self.assertEqual(result["source"], "tencent_free")
        self.assertNotIn("ftshare_key_configured", result)
        primary.assert_not_called()


if __name__ == "__main__":
    unittest.main()
