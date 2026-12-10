"""DeepSeek Harness persistent template adapter; Codex uses session memory."""
from tools.drawing_templates import template_operation
from tools.lines import LineError


def manage_templates(action, name=None, drawings=None):
    from tools.user_state import transaction
    return transaction("drawing-templates-v1.json", lambda state: template_operation(state, action, name=name, drawings=drawings))


def load_template(name):
    item = next((item for item in manage_templates("list")["templates"] if item["name"] == name), None)
    if item is None: raise LineError("template_not_found", "模板不存在，请先读取模板列表。")
    return item
