from copy import deepcopy
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from codex_runtime.state import CodexChartStore
from codex_runtime.drawing_tasks import draw_many
from tools.lines import LineError
from test_codex_v060 import payload
from test_recent_drawing_candidates import oscillating_rows


def test_codex_batch_undo_redo_preserves_other_data_and_rejects_unconfirmed_history():
    store = CodexChartStore()
    state = store.create(payload())
    original = deepcopy(state.payload)
    def prepare(edit, request):
        return store.prepare(state.context_ref, state.revision, state.chart_session, "TEST.X", request, edit)
    first = prepare({"kind": "drawing_batch", "action": "create", "edits": [
        {"kind": "horizontal_line", "action": "create", "price": 100.0},
        {"kind": "horizontal_line", "action": "create", "price": 110.0}]}, "two")
    assert len(first["object"]["objects"]) == 2
    store.apply(state.context_ref, first["chart_session"])
    after = deepcopy(state.payload)
    edit = {"kind": "drawing_history", "action": "update", "history_session": first["chart_session"], "history_direction": "undo"}
    with pytest.raises(LineError, match="App"):
        prepare(edit, "unconfirmed")
    store.acknowledge(state.context_ref, first["chart_session"], rendered=True)
    undo = prepare(edit, "undo")
    store.apply(state.context_ref, undo["chart_session"])
    assert state.payload["chartCommands"] == original["chartCommands"]
    store.acknowledge(state.context_ref, undo["chart_session"], rendered=True)
    redo = prepare({**edit, "history_direction": "redo"}, "redo")
    store.apply(state.context_ref, redo["chart_session"])
    assert state.payload["chartCommands"] == after["chartCommands"]


def test_codex_multi_tool_task_uses_same_candidates_and_replay_cannot_restore_old_payload():
    store = CodexChartStore()
    value = payload()
    value.update(symbol="600519.XSHG", data_meta={"source": "ftshare"})
    value["chartCommands"][0]["rows"] = oscillating_rows(datetime(2025, 1, 1, 15, tzinfo=ZoneInfo("Asia/Shanghai")), 130)
    state = store.create(value)
    args = (store, state.context_ref, value["symbol"], "combo", [{"tool": "horizontal"}, {"tool": "trend"}])
    result = draw_many(*args)
    assert result["status"] == "applied"
    assert len(result["items"]) == 2
    assert all(item["status"] == "applied" for item in result["items"])
    revision = state.revision
    replay = draw_many(*args)
    assert replay["replayed"] is True
    assert "chart_payload" not in replay
    assert state.revision == revision


def test_codex_box_template_recalculates_three_objects_atomically_and_undoes_them(monkeypatch):
    from test_range_candidates import sideways_rows
    from tools.drawing_templates import template_operation
    import tools.user_state
    monkeypatch.setattr(tools.user_state,'transaction',lambda *args,**kwargs: (_ for _ in ()).throw(AssertionError('Codex must not read a DSH store')))
    recipes={}
    template_operation(recipes,'save',name='box',drawings=[{'tool':'box_levels','color':'warning','lower_color':'success'}])
    for scale in (1,2):
        store=CodexChartStore();value=payload();value.update(symbol='600036.XSHG',data_meta={'source':'ftshare'})
        bars=sideways_rows()
        for i,row in enumerate(bars):
            row['time']=1700000000+i*86400
            for key in ('open','high','low','close'):row[key]*=scale
        value['chartCommands'][0]['rows']=bars
        state=store.create(value)
        result=draw_many(store,state.context_ref,value['symbol'],'box-template',recipes['templates'][0]['drawings'])
        assert result['status']=='applied' and len(result['items'][0]['object_ids'])==3
        inventory=store.context(state.context_ref)['drawings']
        assert len(inventory)==3
        assert sorted(item['price'] for item in inventory if item['kind']=='horizontal_line')==[100*scale,110*scale]
        token=result['candidate_chart_session'];store.acknowledge(state.context_ref,token,rendered=True)
        undo=store.prepare(state.context_ref,state.revision,state.chart_session,value['symbol'],'undo-template',{'kind':'drawing_history','action':'update','history_session':token,'history_direction':'undo'})
        assert undo['object']['resulting_object_count']==0 and undo['object']['affected_object_count']==3
        store.apply(state.context_ref,undo['chart_session'])
        assert not store.context(state.context_ref)['drawings']


@pytest.mark.parametrize("outer", ["create", "delete"])
def test_targeted_batch_delete_is_atomic_and_one_undo_restores_ids(outer):
    store = CodexChartStore()
    state = store.create(payload())

    def prepare(edit, request):
        return store.prepare(state.context_ref, state.revision, state.chart_session, "TEST.X", request, edit)

    def apply(candidate):
        store.apply(state.context_ref, candidate["chart_session"])
        store.acknowledge(state.context_ref, candidate["chart_session"], rendered=True)

    made = prepare({"kind": "drawing_batch", "action": "create", "edits": [
        {"kind": "horizontal_line", "action": "create", "name": n, "price": p}
        for n, p in zip("ABC", (100, 101, 100))]}, "three")
    a, b, c = made["object"]["objects"]
    assert c["warnings"][0]["matching_object_ids"] == [a["id"]]
    assert "warnings" not in a and "warnings" not in b
    apply(made)
    original = deepcopy(state.payload["chartCommands"])
    children = [{"kind": "horizontal_line", "action": "delete", "object_id": o["id"]} for o in (a, c)]
    def batch(items):
        return {"kind": "drawing_batch", "action": outer, "edits": items}
    for second in (children[0], {**children[1], "object_id": "missing"},
                   {**children[1], "kind": "channel"}, {"action": "delete", "kind": "horizontal_line"},
                   {"action": "delete", "kind": "all_drawings"}, {**children[1], "price": 100}):
        with pytest.raises(LineError) as failure:
            prepare(batch([children[0], second]), "invalid")
        if second.get("object_id") == "missing":
            assert failure.value.code == "id_not_found" and "missing" in str(failure.value)
        elif second["kind"] == "channel":
            assert failure.value.code == "drawing_kind_mismatch"
        assert state.payload["chartCommands"] == original and len(state.candidates) == 1
    if outer == "delete":
        with pytest.raises(LineError):
            prepare(batch([children[0], {"kind": "horizontal_line", "action": "create", "price": 12}]), "mixed")
    assert "delete_summary" not in made["object"]
    removed = prepare(batch(children), "remove")
    assert removed["object"]["delete_summary"] == {"matched_count": 2, "not_found_count": 0, "message": "将删除 2 个对象，0 个未找到。尚未应用。"}
    apply(removed)
    assert state.payload["chartCommands"] == [cmd for cmd in original if cmd.get("id") not in (a["id"], c["id"])]
    undo = prepare({"kind": "drawing_history", "action": "update", "history_session": removed["chart_session"],
                    "history_direction": "undo"}, "undo")
    apply(undo)
    assert state.payload["chartCommands"] == original
