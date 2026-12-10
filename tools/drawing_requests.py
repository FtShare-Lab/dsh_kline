"""Common named drawing requests and analysis mapping for both hosts."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class DrawingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tool: Literal["horizontal", "trend", "fibonacci", "abc", "channel", "rectangle",
                  "double_top", "double_bottom", "head_shoulders_top", "head_shoulders_bottom", "platform", "nine_count", "box_levels"]
    direction: Literal["ascending", "descending", "both"] = "both"
    lookback_bars: int = Field(default=240, strict=True, ge=60, le=300)
    candidate_number: int = Field(default=1, strict=True, ge=1, le=5)
    name: str | None = Field(default=None, max_length=48)
    color: Literal["info", "warning", "danger", "success"] | None = None
    lower_color: Literal["info", "warning", "danger", "success"] | None = None
    upper_color: Literal["info", "warning", "danger", "success"] | None = None
    lower_name: str | None = Field(default=None, max_length=48)
    upper_name: str | None = Field(default=None, max_length=48)

    @model_validator(mode="after")
    def validate_boundary_styles(self):
        if self.tool != "box_levels" and any(getattr(self, field) is not None for field in ("lower_color", "upper_color", "lower_name", "upper_name")):
            raise ValueError("边界样式仅适用于 box_levels。")
        return self


def analysis_for(request):
    tool = request.tool
    if tool in {"horizontal", "trend", "fibonacci", "abc"}:
        return "recent_drawing_candidates", {"drawing_type": tool, "lookback_bars": request.lookback_bars, "max_candidates": 5}, {
            "horizontal": "horizontal_line", "trend": "trend_line", "fibonacci": "fibonacci_retracement", "abc": "labeled_polyline"}[tool]
    if tool == "channel":
        return "channel_candidates", {"direction": request.direction, "lookback_bars": request.lookback_bars,
                                      "closed_daily_only": True, "max_candidates": 5}, "channel"
    if tool in {"rectangle", "box_levels"}:
        return "range_candidates", {"closed_daily_only": True, "max_candidates": 5}, "rectangle"
    if tool == "nine_count":
        return "nine_count", {"display_bars": 30}, "nine_count"
    return "price_pattern_candidates", {"pattern_types": [tool], "lookback_bars": request.lookback_bars,
                                        "max_candidates": 5}, "price_pattern"


def request_edits(request, result, kind):
    summary = result["summary"]
    candidates = summary.get("candidates", [])
    if not (bool(summary.get("marks")) if kind == "nine_count" else len(candidates) >= request.candidate_number):
        return []
    edit = {"kind": kind, "action": "create"}
    if kind == "nine_count": edit["result_ref"] = result["result_ref"]
    else: edit.update(candidate_result_ref=result["result_ref"], candidate_number=request.candidate_number, user_confirmed_candidate=True)
    for key in ("name", "color"):
        if getattr(request, key) is not None: edit[key] = getattr(request, key)
    if request.tool != "box_levels": return [edit]
    candidate = candidates[request.candidate_number - 1]
    return [edit, *[{"kind": "horizontal_line", "action": "create", "price": candidate[side + "_price"],
                     "name": getattr(request, side + "_name") if getattr(request, side + "_name") is not None else label,
                     "color": getattr(request, side + "_color") or request.color or "info"}
                    for side, label in (("lower", "下沿 / Lower"), ("upper", "上沿 / Upper"))]]

