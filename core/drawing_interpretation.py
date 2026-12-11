"""Evidence labels for drawings; metadata never grants drawing authority."""
from copy import deepcopy


def polyline_interpretation(points, *, automatic=False):
    labels = [point.get("label") for point in points]
    result = {
        "selection_source": "automatic_geometry_rule" if automatic else "caller_supplied_points",
        "selector_identity": "algorithm" if automatic else "not_recorded_user_or_model",
        "validation_scope": "abc_price_geometry" if automatic else "explicit_polyline_anchors",
        "pivot_confirmation": {"verified": automatic, "left_bars": 2, "right_bars": 2,
                               "meaning": "strict_local_extremum_not_wave_completion"} if automatic else {"verified": False},
        "validated_checks": (["strict_local_extrema", "ordered_anchors", "abc_spacing_and_span",
                              "abc_amplitude_and_ratios", "recent_endpoint"] if automatic else
                             ["loaded_bar_anchor_times", "ordered_anchors", "unique_labels", "positive_prices"]),
        "elliott_wave_validated": False,
        "wave_completion": "not_determined",
        "not_validated": ["elliott_subwave_structure", "unique_wave_count", "wave_completion", "price_forecast"],
        "message": ("系统筛选的 ABC 价格几何候选；拐点确认不等于浪型或 C 浪结束确认。" if automatic else
                    "调用方指定锚点的折线标注；未记录是用户还是模型选点，未验证拐点或浪型。"),
    }
    if labels == ["0", "A", "B", "C"]:
        prices = [float(point["price"]) for point in points]
        lengths = [abs(b - a) for a, b in zip(prices, prices[1:])]
        result["measurements"] = {
            "leg_lengths": dict(zip(("origin_to_a", "a_to_b", "b_to_c"), lengths)),
            "b_retracement_of_a": lengths[1] / lengths[0] if lengths[0] else None,
            "c_length_relative_to_a": lengths[2] / lengths[0] if lengths[0] else None,
            "ratio_basis": "absolute_leg_lengths_divided_by_abs_origin_to_a",
        }
    return result


def interpreted_edit_object(edit, obj):
    """Annotate response objects only, leaving stored geometry and guards unchanged."""
    result = deepcopy(obj)
    if edit.kind == "drawing_batch":
        for index, (child, item) in enumerate(zip(edit.edits, result.get("objects", []))):
            # Child schemas have already been checked by the host's edit model.
            parsed = type(edit).model_validate(child)
            result["objects"][index] = interpreted_edit_object(parsed, item)
    elif edit.kind == "labeled_polyline" and edit.action != "delete":
        result["interpretation"] = polyline_interpretation(
            result.get("points", []), automatic=bool(edit.candidate_result_ref))
        if edit.action == "update" and not edit.candidate_result_ref and not edit.result_ref:
            result["interpretation"].update(selection_source="caller_supplied_edit",
                validation_scope="explicit_polyline_edit",
                message="本次为调用方修改既有折线；未重新验证自动几何规则或浪型。")
    return result
