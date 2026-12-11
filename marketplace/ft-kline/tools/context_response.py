"""Public MCP response projection. A read never grants write permission."""


def context_response(data, *, summary):
    status = data.get("source_status") or {}
    guarded = data.get("guarded_apply_supported", data.get("edit_capability") == "guarded")
    action = status.get("next_action", "read_fresh_context")
    if not guarded:
        action = "observation_only"
    elif data.get("state") != "ready" or data.get("observation_stability", {}).get("stable") is False:
        action = "read_fresh_context"
    elif data.get("source_chart_session") and (not status or status.get("phase") == "aligned" or status.get("reason") == "not_checked"):
        action = "prepare_chart_edit"
    guidance = {"next_action": action, "note": "source_status.edit_authorized refers only to the source handoff. Guarded preparation checks the current chart and revision separately."}
    if not summary:
        return {**data, "detail": "full", "edit_guidance": guidance}
    keys = ("ok", "context_ref", "revision", "source_chart_session", "symbol", "interval", "interval_value",
            "adjust", "state", "selected_drawing_id", "selected_drawing_status", "drawing_workflow",
            "guarded_apply_supported", "edit_capability", "source_status", "observation_stability")
    return {**{key: data[key] for key in keys if key in data}, "detail": "summary", "edit_guidance": guidance}
