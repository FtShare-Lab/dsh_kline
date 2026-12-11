# ABC 选点来源与验证范围验收

日期：2026-12-11（北京时间）。现有 `test` 分支上的本地优化，未推送或发布；包版本未变。未将本次改动混入原有 README 与截图的未提交工作。

## 行为

- 自动 ABC 候选仍使用原来的 `recent_drawing_v2` 几何阈值、排序和四点投影。返回 `interpretation.selection_source=automatic_geometry_rule`，列出验证范围、局部极值确认窗口和未验证事项。
- 手动 `labeled_polyline` 的计算及受保护准备结果使用 `caller_supplied_points`；不根据调用方身份猜测是用户选点还是模型选点。直接修改既有折线标记为 `caller_supplied_edit`，不继承过去的自动验证结论。
- 四点标签为 0/A/B/C 时返回三段绝对长度、B/A 与 C/A，比值以1代表100%，明确以 `abs(origin_to_a)` 为分母。仅有 A/B/C 三点时不冒充三段 ABC，也不计算缺少起点的比例；第一段为零时比值为 null。
- `elliott_wave_validated=false`、`wave_completion=not_determined`。局部极值确认不等于确认 C 浪结束，几何比例一致不等于检查了艾略特子浪、唯一数浪或后市方向。
- 无合格候选时，返回最多一组 `review_sequence`、首个阻断原因与其他未通过项数量。按通过检查数量及时间选择复核对象，既不是最近距离也不是概率排名。暂定角色标记和 `eligible_for_drawing=false` 明示它不可作为合格候选落图。
- 说明只加入工具响应和分析结果，不写入图形命令，不修改持久几何、旧引用权限、应用回执或撤销机制。旧图形来源不被追溯猜测。

## 验证

- 针对性测试：41 项通过、5 子测试通过。覆盖自动四点、调用方四点、缺少起点、零幅度、两种宿主的批量响应、修改后不沿用自动确认、失败组合不可落图及原有绘图事务。
- 完整 `pnpm test`：Node 543 项通过；Python 763 项通过、1 跳过、365 子测试通过。
- 构建、DSH 发行包校验、Codex 178 文件包校验与公开副本同步验证通过。
- Codex 包复制到全新含中文及空格的安装目录，经 Node 启动入口运行 Desktop 模式 MCP：创建外部数据图，调用实际 `run_chart_function(labeled_polyline)`，核对选点来源与 C/A 比值，再用真实结果引用准备绘图，确认来源说明一致、`apply_status=not_requested`、浪型结束未确定；同时验证 CLI 模式启动。
- 独立 DeepSeek Harness Web profile 完成实际 TGZ 安装、MCP / 图表启动、鉴权路由、匿名和跨站拒绝检查。

安装验收发现 Codex 手动计算使用独立返回路径，初次包检查未取得 interpretation；已补齐该路径，并增加计算与准备结果一致性的回归测试，再完成最终包检查。

本轮没有替换正在使用的原生 Desktop 插件或声称做过新增页面的像素验收。样例数值用于比例计算测试，不表示复核了用户反馈中未知标的的行情和日期。

最终本地 TGZ SHA-256：`176cd1da9c57615c086b60c7075c5be78e4588b2054a066e3c02f7c0c906815e`。

最终本地 Codex ZIP SHA-256：`8f0628c6425e0132cb9145069a7f4031e6728363a6ab181dcd923f51b3e7c80a`。
