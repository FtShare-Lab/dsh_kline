# Super K-Line 改名与旧用户迁移

当前候选为 `superkline@0.8.0`，尚未发布。公开稳定版 v0.7.1 的 npm 安装名仍为 `@ftshare-lab/dsh-kline`。在新包和市场条目正式上线前，现有用户继续用原插件即可。

## Desktop 老用户从 0.7.1 升级

适用于在 DeepSeek Harness Desktop 市场通过 npm 安装的用户。公开市场切换前请继续使用 0.7.1。还没看到迁移按钮时，不用卸载或另装。

1. 上线后，在日常使用的同一 Desktop 配置中打开「插件市场 → 已安装」，找到原来的 K 线插件。
2. 点 **Migrate to new name**，核对新包名为 `superkline`，再点 **Migrate and update**。
3. 看到 **Updated — restart to apply** 后，完整退出并重开 Desktop。确认只有一个 K 线插件处于启用状态，再打开自选，核对分组、顺序和行情源设置。无需重新输入已有的持久化 Key。
4. 如果自选或配置看起来为空，先核对当前 Desktop 配置与升级前是否相同。保留原配置，不要清空数据或删除旧目录。历史绘图的恢复条件见[自选工作流说明](watchlist-workflows.md)。

## 其他安装方式与兼容范围

- DSH 市场通过条目的 `previousNpm` 识别旧包。普通 npm 更新不会跨包名迁移。
- **Codex 用户**继续通过原市场更新 `ft-kline@ftshare`。目录显示名为 `Super K-Line`，图表内按当前界面语言显示名称。插件和 MCP 的内部标识保留，原有安装无需改名。Codex 会话内的数据仍遵循原有的会话生命周期。
- **通过源码、压缩包或本地路径安装的用户**不属于上述 npm 来源迁移的覆盖范围。请保留原安装和配置，不要同时启用新旧两份。
- 切换浏览器、访问端口、宿主配置或清除站点存储可能改变可见的界面偏好。此次改名保留原存储键、路由、工作台标识和 `DSH_KLINE_*` 环境变量。

## 维护者的切换顺序

1. 在 `test` 完成改名与兼容验收，保留原 npm 包、用户存储位置和 Codex 安装标识。
2. 经授权推送并通过 CI，完成 Desktop 升级验收，再将通过验收的改动合入 `main`。
3. 在公开发布新包前，由仓库管理员将 GitHub 仓库改为 `FTShare-Lab/SuperKLine`。核对新地址、旧仓库跳转、Codex 已添加的源和发布流水线；保留旧仓库路径的跳转。
4. 经发布授权后发布新包，验收官方 npm、镜像与全新安装。然后把带 `previousNpm` 的市场条目切到新包。同步 README 的稳定版徽章、安装示例和下载入口，再从旧安装做一次线上迁移。期间保留旧包，不要求未迁移用户卸载。

## DSH Desktop 市场迁移实测

2026-12-10，macOS 上的 DeepSeek Harness Desktop `0.2.2-rc.5`、Plugin Market `1.86.1`。候选包为 `superkline@0.8.0-dev.20261210.7`，来自提交 `764dccd`。使用独立 Desktop 配置、Electron 用户目录、插件状态与凭据文件。市场目录和候选包由本机只读测试源提供，旧包的 SHA-512 与官方 npm 的 v0.7.1 记录一致。

1. 在 Desktop 的 **Plugins → Add plugin** 按 npm 名称安装并启用 `@ftshare-lab/dsh-kline@0.7.1`。在旧插件中写入三只自选、两个自定义分组和一个仅用于离线验收的行情源 Key，在设置中选择深色主题和绿涨红跌。
2. 在 **Plugin Market → Installed** 找到旧包的 v0.7.1 行，点 **Migrate to new name**。弹窗列出旧包和新包 `superkline`，点 **Migrate and update**。过程中没有手动卸载，也没有在发现页另装新包。
3. 市场显示 **Updated — restart to apply**。选 **Apply on next restart**，完整退出测试 Desktop，再以相同配置重新启动。市场中只有新版 K 线插件，状态为 **Enabled / Up to date**。

| 核对项 | 重启后的结果 |
| --- | --- |
| 自选与分组 | 与旧插件读回的完整记录逐项一致，包括分组和标的顺序。在新版侧栏切换“沪深观察”看到招商银行、平安银行，切换“长线跟踪”看到贵州茅台。默认分组也保留。 |
| 行情源配置 | 配置文件 SHA-256 未变，新插件报告已配置且已持久化。使用测试 Key，未验证真实账号的联网行情权限。 |
| 界面偏好 | 设置仍显示深色主题、绿涨红跌，插件首次引导未重现。 |
| 宿主状态 | 直接依赖和启用清单中只有 `superkline`，旧包安装目录不存在，新插件能实际打开。 |

以下截图记录当次测试的候选版本，后续调整了界面显示名。

[迁移确认框](images/superkline/desktop-migration/02-confirm.png) · [重启后的自选侧栏](images/superkline/desktop-migration/04-restored-watchlist.png) · [重启后的市场状态](images/superkline/desktop-migration/05-market-after-restart.png)

本次覆盖独立 npm 安装的 macOS Desktop。公开目录尚未切换，未测实际发包后的镜像同步、版本冷却期、Windows 或组合包升级。

## 复现 DSH Web 验收

使用公开 v0.7.1 的原始 npm 压缩包、从本分支构建的新包，以及独立的 DSH Web 配置。测试从本机只读 npm 测试源提供这两个包，模拟市场条目的 `previousNpm`，调用真实市场迁移接口并重启宿主。测试不发布包，不访问已有用户的配置。宿主为 DSH Web 0.2.2-rc.5，市场插件为 dshmarket 1.86.1。

```sh
npm pack @ftshare-lab/dsh-kline@0.7.1 --pack-destination "$TMPDIR"
node scripts/build-release-package.mjs "$TMPDIR/superkline-test.tgz"
node scripts/smoke-superkline-migration.mjs "$TMPDIR/ftshare-lab-dsh-kline-0.7.1.tgz" "$TMPDIR/superkline-test.tgz"
```

`DSH_KLINE_TEST_DSH_BIN` 指向宿主的 `lib/bin.js`，`DSH_KLINE_TEST_VENV` 指向安装了项目 Python 依赖的虚拟环境。设置 `SUPERKLINE_TEST_PLAYWRIGHT` 为 Playwright 模块路径，并用 `SUPERKLINE_TEST_CHROME` 指定 Chromium 可执行文件，可同时执行浏览器验收。

2026-12-10 本地验收通过。市场的更新检查为已安装的旧包返回了迁移目标 `superkline`。确认迁移并重启后，两个分组、三只自选的完整记录与顺序一致；测试用行情源配置文件摘要未变，新版能读到配置。宿主只注册了新版，旧包已从该配置的直接依赖中移除。浏览器验收使用同一地址和浏览器上下文检查深色主题、涨跌颜色、欢迎页状态和自选侧栏。

## English

Existing users can stay on the published v0.7.1 package until the new package and catalog entry are live. For npm installations managed by the DSH market, confirm the source migration there and restart the same host profile. No manual uninstall or second installation is required. A plain npm update cannot switch package names. Codex keeps its existing installation identity, `ft-kline@ftshare`. Local checkouts and archive installs are outside the DSH market migration test.

The smoke test above uses the released old package, a locally built candidate, an isolated DSH Web profile, and the real market migration handler. It compares watchlists and provider configuration across a restart. Its optional browser checks cover theme, price colors, onboarding and the watchlist panel at the same origin. A separate macOS Desktop 0.2.2-rc.5 test used the Installed tab in Plugin Market 1.86.1 to migrate v0.7.1 to the local candidate. After a full app restart, all three symbols, the default group and two custom groups, provider settings, theme and price colors were retained. Only the new package was enabled. The test used a synthetic key and an isolated catalog.


## 推送测试分支前复核（2026-12-11）

用官方 npm 完整性摘要核对旧包后，在临时 DSH Web 配置中运行市场迁移回归。候选包与日常 Desktop 安装的 `daea99e` 构建一致。旧包 v0.7.1 收到从 `@ftshare-lab/dsh-kline` 到 `superkline` 的改名提示，真实市场迁移接口完成更新。重启后只启用新版，自选、分组归属和持久化行情源配置均通过比对。

本次使用本地测试目录与测试凭据，未改公开市场。原生 Desktop 市场界面和外观偏好的实测见上文。日常 Desktop 另行验证了本地包原位升级；该安装方式不经过市场。
