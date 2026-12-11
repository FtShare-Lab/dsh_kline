from copy import deepcopy
from datetime import datetime, timezone

import pytest

from core.drawing_interpretation import interpreted_edit_object, polyline_interpretation
from codex_runtime.functions import run_chart_function
from codex_runtime.state import CodexChartEdit, CodexChartStore
from tools.automatic_analysis import candidate_edit_parameters
from tools.chart_edits import ChartEdit
from tools.drawing_requests import DrawingRequest, candidate_diagnostic
from tools.lines import LineError
from tools.recent_drawing_candidates import recent_drawing_candidates
from test_recent_drawing_candidates import abc_rows


def explicit_points():
    return [{"label": label, "time": index + 1, "price": price}
            for index, (label, price) in enumerate(zip("0ABC", (3.417, 2.814, 3.158, 2.521)))]


def test_manual_labels_and_ratios_never_become_wave_or_pivot_validation():
    result = polyline_interpretation(explicit_points())
    assert result["selection_source"] == "caller_supplied_points"
    assert result["selector_identity"] == "not_recorded_user_or_model"
    assert result["pivot_confirmation"]["verified"] is False
    assert result["elliott_wave_validated"] is False
    assert result["wave_completion"] == "not_determined"
    assert "elliott_subwave_structure" in result["not_validated"]
    ratios = result["measurements"]
    assert ratios["b_retracement_of_a"] == pytest.approx(.344 / .603)
    assert ratios["c_length_relative_to_a"] == pytest.approx(.637 / .603)
    assert ratios["ratio_basis"] == "absolute_leg_lengths_divided_by_abs_origin_to_a"
    assert "measurements" not in polyline_interpretation(explicit_points()[1:])
    flat = explicit_points()
    flat[1]["price"] = flat[0]["price"]
    assert polyline_interpretation(flat)["measurements"]["b_retracement_of_a"] is None


@pytest.mark.parametrize("model", [ChartEdit, CodexChartEdit])
def test_response_metadata_never_changes_commands_or_infers_an_old_objects_source(model):
    obj = {"type": "DRAW_AGENT_POLYLINE", "id": "poly_test", "points": explicit_points()}
    original = deepcopy(obj)
    edit = model(kind="labeled_polyline", action="update", object_id="poly_test", name="only a style change")
    result = interpreted_edit_object(edit, obj)
    assert obj == original and "interpretation" not in obj
    assert result["interpretation"]["selection_source"] == "caller_supplied_edit"
    assert not result["interpretation"]["pivot_confirmation"]["verified"]
    batch = model(kind="drawing_batch", action="create", edits=[
        {"kind": "labeled_polyline", "action": "create", "result_ref": "a" * 64}])
    grouped = interpreted_edit_object(batch, {"objects": [obj], "count": 1})
    assert grouped["objects"][0]["interpretation"]["selection_source"] == "caller_supplied_points"


def test_automatic_geometry_metadata_reaches_preparation_without_changing_anchors():
    rows = abc_rows()
    store = CodexChartStore()
    state = store.create({"symbol": "600519.XSHG", "interval": "day", "interval_value": 1,
                          "data_meta": {"source": "ftshare"},
                          "chartCommands": [{"type": "SET_CANDLES", "rows": rows}]})
    current = store.context(state.context_ref)
    analyzed = run_chart_function(store, state.context_ref, current["revision"], current["source_chart_session"],
                                 "600519.XSHG", "recent_drawing_candidates", {"drawing_type": "abc"})
    candidate = analyzed["summary"]["candidates"][0]
    assert candidate["interpretation"]["selection_source"] == "automatic_geometry_rule"
    assert candidate["interpretation"]["pivot_confirmation"]["verified"]
    assert not candidate["interpretation"]["elliott_wave_validated"]
    assert len(candidate["geometry_checks"]) == 10
    prepared = store.prepare(state.context_ref, current["revision"], current["source_chart_session"],
                             "600519.XSHG", "auto-proof", {"kind": "labeled_polyline", "action": "create",
                             "candidate_result_ref": analyzed["result_ref"], "candidate_number": 1,
                             "user_confirmed_candidate": True})
    evidence = prepared["object"]["interpretation"]
    assert evidence["validation_scope"] == "abc_price_geometry"
    assert evidence["wave_completion"] == "not_determined"
    assert [p["time"] for p in prepared["object"]["points"]] == [rows[i]["time"] for i in (30, 40, 47, 55)]
    assert all("interpretation" not in cmd for cmd in state.candidates[prepared["chart_session"]].edited_payload["chartCommands"])


def test_failed_sequence_is_explainable_but_never_a_drawable_candidate():
    summary = recent_drawing_candidates(abc_rows(111), symbol="600519.XSHG", provider="ftshare",
                                       drawing_type="abc", now=datetime(2026, 11, 10, tzinfo=timezone.utc))
    diagnostic = candidate_diagnostic(DrawingRequest(tool="abc"), summary)
    review = diagnostic["review_sequence"]
    assert summary["candidate_count"] == 0 and summary["candidates"] == []
    assert review["eligible_for_drawing"] is False and review["roles_are_provisional"] is True
    assert review["first_blocker"] == diagnostic["first_blocker"] == "c_relative_length"
    assert "80%–250%" in diagnostic["message"]
    assert review["additional_blocker_count"] >= 1  # Also fails to extend past A.
    assert len(review["points"]) == 4 and "result_ref" not in review
    with pytest.raises(LineError) as error:
        candidate_edit_parameters("labeled_polyline", summary, 1)
    assert error.value.code == "candidate_not_found"


def test_codex_manual_calculation_exposes_same_evidence_as_guarded_preparation():
    rows = abc_rows()
    store = CodexChartStore()
    state = store.create({"symbol":"600519.XSHG","interval":"day","interval_value":1,
                          "chartCommands":[{"type":"SET_CANDLES","rows":rows}]})
    binding = {"context_ref":state.context_ref,"expected_revision":state.revision,
               "chart_session":state.chart_session,"symbol":"600519.XSHG"}
    points = [{**point,"time":str(rows[index]["time"])} for index,point in zip((30,40,47,55),explicit_points())]
    calculated = run_chart_function(store, **binding, function="labeled_polyline", parameters={"points":points})
    evidence = calculated["summary"]["interpretation"]
    assert evidence["selection_source"] == "caller_supplied_points"
    assert evidence["measurements"]["b_retracement_of_a"] == pytest.approx(.344/.603)
    prepared = store.prepare(**binding,request_id="manual-proof",edit={"kind":"labeled_polyline","action":"create",
                                                                     "result_ref":calculated["result_ref"]})
    assert prepared["object"]["interpretation"] == evidence


def test_duplicate_polyline_geometry_ignores_point_names_but_not_price_time_or_interval():
    from core.drawing_interpretation import prepared_edit_object
    points = explicit_points()
    base = {"type": "DRAW_AGENT_POLYLINE", "id": "existing", "interval": "day", "points": points}
    other_interval = {**base, "interval": "week", "id": "weekly"}
    different = {**base, "id": "different", "points": [{**points[0], "price": 4}, *points[1:]]}
    fresh = {**base, "id": "new", "label": "relabelled", "color": "warning",
             "points": [{**point, "label": str(i)} for i, point in enumerate(points)]}
    source = {"chartCommands": [other_interval, base, different]}
    candidate = {"chartCommands": [*source["chartCommands"], fresh]}
    edit = ChartEdit(kind="labeled_polyline", action="create", result_ref="f"*64)
    result = prepared_edit_object(edit, fresh, source, candidate)
    assert result["warnings"][0]["matching_object_ids"] == ["existing"]
    assert "warnings" not in fresh
