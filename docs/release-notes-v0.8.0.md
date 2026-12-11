# 超级K线助手 0.8.0

发布候选，尚未上线。公开稳定版仍为 `@ftshare-lab/dsh-kline@0.7.1`。

## 这次可以做什么

- **用一句话画图。** 让 Agent 在同一张图上画 ABC 折线和下降通道。没有合格形态时，可以查看最接近的锚点和未通过的规则。ABC 标注只描述所选点位，无法据此确认一段行情已经结束。
- **批量管理自选和图形。** 按自选分组巡检 MA、RSI，一批最多 50 个标的，重复标的只计算一次。扫描不会切换当前图表。要清理图形，可以先核对待删数量，再一次删除选定的对象。任一 ID 无效，整批都不会应用。
- **切换对话时保留绘图进度。** 在 Desktop 经典侧栏从 A 切到 B，已经请求应用的修改可以等你回到 A。仅保留当前和上一个对话，未送达的请求最多等十分钟。图表状态变化或请求过期会在原对话提示，已送达的指令不会重发。
- **减少 Agent 反复读图的开销。** 默认上下文只给图表摘要，K 线和批量扫描结果可按需分页。只预览或准备绘图不会修改图表。
- **复用绘图规则，跟踪价格。** 可保存模板，在另一标的上重新计算。Desktop 行情服务运行时能在关闭图表后继续检查价格预警，退出或休眠会停止。免费行情的覆盖、周期和额度取决于公开源及账号权限。

## 现有用户怎么升级

现在继续用原插件即可。新包和市场条目上线后，Desktop 市场用户在原配置的「已安装」列表确认迁移至 `superkline`，然后重启。无需卸载。已在 macOS Desktop 的测试市场验证自选、分组顺序、持久化行情源配置和主题均保留。源码和手动安装的压缩包不走这条迁移路径。

Codex 继续更新原插件 `ft-kline@ftshare`。原市场源和安装标识保留。绘图恢复限制及不同安装方式见[升级指引](superkline-migration.md)和[自选工作流](watchlist-workflows.md)。

## English

Super K-Line 0.8.0 is an unpublished release candidate. It adds group watchlist scans of up to 50 symbols, batched chart edits with a deletion preview, and paged market data for agents. In the classic Desktop sidebar, a requested drawing can resume when you return to its conversation, subject to the original chart state and a ten-minute delivery window.

Keep using 0.7.1 until the public market offers the migration. Then open the installed plugin in the same Desktop profile, confirm the new package name and restart. Codex users keep the existing plugin ID. See the [upgrade guide and coverage](superkline-migration.md#english).
