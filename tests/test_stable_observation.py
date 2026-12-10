import asyncio
import pytest
from core.stable_observation import stable_observation
from tools.lines import LineError


def test_read_waits_out_mount_revisions_then_returns_the_latest_observation():
    versions = iter([2, 4, 10, 10, 10, 10])
    reads = []
    def read():
        revision = next(versions, 10)
        reads.append(revision)
        return {"context_ref": "current", "state": "ready", "revision": revision, "symbol": "TEST.US"}
    result = asyncio.run(stable_observation(read))
    assert result["revision"] == 10
    assert result["observation_stability"]["stable"]
    assert reads[:3] == [2, 4, 10]


def test_continuously_changing_view_fails_before_analysis_without_weakening_guards():
    counter = 0
    def read():
        nonlocal counter
        counter += 1
        return {"state": "ready", "revision": counter}
    with pytest.raises(LineError) as error:
        asyncio.run(stable_observation(read, timeout_seconds=0.25))
    assert error.value.code == "chart_view_stabilizing"


def test_loading_and_explicit_no_wait_do_not_poll():
    assert asyncio.run(stable_observation(lambda: {"state": "loading"}))["observation_stability"] == {"checked": False}
    assert asyncio.run(stable_observation(lambda: {"state": "ready"}, wait=False))["observation_stability"] == {"checked": False}


def test_stale_or_inactive_references_are_not_replaced_by_a_different_reference():
    def read(): raise LineError("chart_view_inactive", "inactive")
    with pytest.raises(LineError, match="inactive"):
        asyncio.run(stable_observation(read))


def test_explicit_read_only_mount_wait_can_retry_the_same_scoped_reader():
    calls = 0
    def read():
        nonlocal calls
        calls += 1
        if calls < 3: raise LineError("chart_view_inactive", "mounting")
        return {"state":"ready", "context_ref":"same-conversation-proof", "revision":1}
    result = asyncio.run(stable_observation(read, retry_inactive=True))
    assert result["context_ref"] == "same-conversation-proof" and result["observation_stability"]["stable"]
