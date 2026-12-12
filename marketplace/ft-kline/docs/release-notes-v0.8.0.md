# 超级K线助手 0.8.0

**免费行情数据、自然语言画线和自选批量管理，放在同一个看盘流程里。**

这一版带来了新的名字 **Super K-Line · 超级K线助手**，也围绕日常使用做了一轮改进。你可以让 Agent 巡检一组自选，在图上解释和修改关键点位，切到另一个对话处理事情，再回来继续看结果。界面更简洁，画不出来、数据不可用或操作没有完成时，原因也更清楚。

0.8.0 已发布至 npm，官方源与国内镜像已通过下载校验。公开市场迁移正在接入，旧版市场用户请保留现有插件，等待原条目的迁移提示。以下介绍从 0.7.1 到 0.8.0 的整轮变化。

## 自选多了，可以按组看

打开自选侧栏，选择「巡检当前分组」，就能把一组标的的趋势、均线位置和 RSI 放在一张表里对照。可以筛选、停止扫描，点开感兴趣的标的再看图，巡检本身不会打断当前图表。

也可以直接对 Agent 说：

> 扫一下我的自选，按分组看看哪些在 MA60 上方，哪些 RSI 偏热，标明数据日期。

批量分析每批最多支持 50 个标的，重复代码会合并计算。某一只取数失败时，会单独说明，其他结果仍可查看。结果保留来源和日期，方便区分当日行情、历史记录和数据不足的情况。趋势与 RSI 是技术观察，不能当作买入排序。

## 画图之后，还能接着改、一起改

一句话提出绘图需求后，可以继续按名称修改图形、调整折线中的某个点，或一次处理多个图形。

> 在当前图上画 ABC 和下降通道，保留已有标注。
>
> 只把这条折线的 C 点改到 48，其他点保持原样。
>
> 删掉我选中的两条线，先告诉我会删哪些。

这一版补齐了多图形一起提交、指定对象批量删除，以及修改后的撤销与重做体验。删除前会列出数量，找不到目标时整批停止。新画的图形与已有图形重合时会提醒，减少不易察觉的重复标注。六点等多点折线也能查看完整范围，逐点编辑后保存。

只让 Agent「先分析」或预览时，图表不会改变。明确请求应用后，才能落到图上。

![159509 日 K 上的通道与折线示例](images/superkline/agent-channel-159509.png)

## 没画出来，也能知道下一步看什么

以前找不到合格形态时，返回内容里有很多内部统计。现在会说明主要阻断原因，给出可复核的点位，部分规则还能看到实测值与阈值。你和 Agent 可以据此检查区间或锚点。

ABC 的说明也更明确，会区分自动规则找到的候选、调用方提供的点位，以及对旧折线的修改。比例说明写清计算依据，不把局部拐点确认说成 C 浪已经结束。未通过的组合只用于复核，不会被当成合格候选直接画上去。

下面的 W-X-Y 是一次具体对话中的六点标注示例。标签由调用方指定，插件没有自动识别艾略特浪型。

![卧龙电驱上的六点 W-X-Y 标注与下降通道](images/superkline/agent-wxy-wolong.png)

## 切走对话，回来继续

在 DeepSeek Harness Desktop 的经典侧栏里，A 对话处理绘图时，可以切到 B，再回到 A 查看结果。已经请求应用、尚未送达的修改会等待原图回来，避免投到 B 的图里。已经送达的操作不会重复发送。

如果等待超时，或者原图的版本和状态发生变化，A 会提示这次修改没有落图。仅做预览或准备不会自动应用。

当前连续切换覆盖当前和上一个对话，未送达请求最多等待十分钟。关闭窗口、重启应用、连续进入第三个对话及独立工作台标签，不属于同一项连续绘图保证。同一对话重新打开标的时，符合恢复条件的已确认图形可以继续使用，具体条件见[自选工作流](watchlist-workflows.md#图形恢复与升级边界)。

## 常用画法存起来，重要价位留个提醒

把常用绘图规则存为模板，换一只标的就能重新计算。比如「箱体＋上下沿」可以一起应用，也能一起撤销。模板保留规则与样式，在新标的上重新找合格位置。

价格预警支持「大于等于」和「小于等于」，也能用选中的水平线填写价位。在 Desktop 行情服务运行期间，关掉图表仍会检查价格，触发后可在预警收件箱查看记录。

预警约每分钟检查一次，应用退出或电脑休眠后停止，可能漏过短暂触价。Codex 模板限当前连接会话，暂不提供关闭图表后的后台预警。

## 侧栏、设置和工作台更顺手

- 中文界面显示「超级K线助手」，英文界面显示「Super K-Line」，名称和产品图标统一。
- 经典侧栏的展开按钮换成更易识别的产品图样，保持窄按钮，并随主题变化。
- 主题跟随宿主，减少宿主浅色、图表深色不一致的情况。仍可在设置中选择独立主题。
- 顶栏原来的「UI」入口收进设置，刷新移到顶栏。设置中的多层边框和重复说明精简，语言选择更紧凑。
- 从工作台入口打开时，可以直接接上当前图表，保留标的、缩放和已有绘图。切回经典侧栏后仍可继续使用。

## 把容易打断使用的小问题修掉

- 修复首次取行情前没有及时读取已保存 Key 的问题，减少已配置却误走免费备用源的情况。
- 无 Key 时，如果公开指数源和匿名接口都不可用，会提示行情源暂不可用，不再误导用户去修改 Key。
- 搜索明确代码时，不再静默换成模糊搜索的第一项。代码有歧义会要求确认，返回的标的不匹配时会停止。
- 改善图表重新加载后的连接恢复、图形恢复与删除状态，避免已删除的对象在返回图表后重新出现。
- 修复自定义均线巡检被误判为历史不足的问题。样本不足会说明缺多少，不把无法计算的值当成有效结果。
- Agent 默认读取更短的图表摘要，需要行情明细时再分批获取。批量结果也能续读，减少长结果被截断和反复读取整张图的开销。
- 行业资金、市场情报和预警保留各自的数据日期，历史记录不再被描述成当前行情。

免费行情覆盖依公开源与账号权限而定。无 Key 可以使用部分沪深、港美股历史日 K 和指数行情，公开接口仍可能延迟、限流或暂时不可用。

## 现有用户怎么升级

目前继续使用原插件即可。新包和市场条目上线后，通过 DSH 市场安装 0.7.1 的用户，在原 Desktop 配置的「已安装」列表确认迁移到新包 `superkline`，然后重启，**无需手动卸载**。

已在 macOS Desktop 的测试市场验证自选、分组与顺序、持久化行情源配置均保留。界面偏好沿用原对话，不能保证新对话继承旧对话的全部外观设置。源码和手动压缩包安装不走市场迁移路径。

Codex 继续更新原插件 `ft-kline@ftshare`，安装标识保留。详见[升级指引](superkline-migration.md)。

## English

**Free market data, natural-language drawing and batch watchlist management in one charting workflow.** Super K-Line 0.8.0 is available on npm. The public market migration is pending rollout. These notes cover the full update from 0.7.1.

- **Review a group of symbols together.** Watchlist scans compare trends, moving-average positions and RSI without switching your current chart. Agents can scan up to 50 symbols per batch, with dates, sources and individual failures retained.
- **Keep working on a drawing.** Edit named objects or individual polyline points, submit several drawings together, and delete selected objects with a count preview. Undo and redo help you review changes. Overlapping geometry produces a warning.
- **Understand an unsuccessful search.** Drawing tools explain the main blocking rule and provide points for review. ABC results distinguish automatic candidates, supplied points and edits. They do not establish Elliott-wave completion.
- **Return to an interrupted conversation.** The classic Desktop sidebar retains the current and previous conversations. Requested edits can wait up to ten minutes for their original chart, with visible failure messages when its state changes. Delivered edits are not sent again.
- **Reuse rules and track prices.** Templates recalculate on another symbol. Desktop price alerts can continue while its chart is closed, as long as the local service is running. Checks run about once a minute and stop during sleep or after exit. Codex templates are session-only and have no background alerts after closing.
- **Use a simpler interface.** Theme-aware sidebar controls, fewer settings borders, a top-bar refresh button and direct access to the current chart from the workbench improve everyday navigation.
- **Recover more reliably.** Saved-key loading, exact-symbol handling, confirmed-drawing recovery and error messages have been improved. Smaller default chart summaries and paged results reduce repeated data reads.

Public-source coverage and availability vary. Keep using 0.7.1 until the market offers migration. Eligible Desktop market users can confirm the new package name and restart without uninstalling. Codex keeps its existing plugin ID. See the [upgrade guide](superkline-migration.md#english) for supported installation paths and data-retention limits.
