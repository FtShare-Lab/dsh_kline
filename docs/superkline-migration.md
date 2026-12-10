# SuperKLine 改名与旧用户迁移

当前为本地开发预览。公开稳定版 v0.7.1 的 npm 安装名仍为 `@ftshare-lab/dsh-kline`。在新包和市场条目正式上线前，现有用户继续用原插件即可。

## 上线后的升级方式

- **通过 DSH 市场从 npm 安装的用户**在原来的宿主和配置中打开市场，看到来源迁移提示时确认一次，再按宿主提示重启。无需手动卸载，也无需另外安装 `superkline`。市场通过条目的 `previousNpm` 识别旧包。普通 npm 更新不会跨包名迁移。
- **Codex 用户**继续通过原市场更新 `ft-kline@ftshare`。产品显示为「SuperKLine · 超级K线助手」。插件和 MCP 的内部标识保留，原有安装无需改名。Codex 会话内的数据仍遵循原有的会话生命周期。
- **通过源码、压缩包或本地路径安装的用户**不属于上述 npm 来源迁移的覆盖范围。请保留原安装和配置，不要同时启用新旧两份。
- 切换浏览器、访问端口、宿主配置或清除站点存储可能改变可见的界面偏好。此次改名保留原存储键、路由、工作台标识和 `DSH_KLINE_*` 环境变量。

## 维护者的切换顺序

1. 在 `test` 完成改名与兼容验收，保留原 npm 包、用户存储位置和 Codex 安装标识。
2. 经授权推送并通过 CI，完成 Desktop 升级验收，再将通过验收的改动合入 `main`。
3. 在公开发布新包前，由仓库管理员将 GitHub 仓库改为 `FTShare-Lab/SuperKLine`。核对新地址、旧仓库跳转、Codex 已添加的源和发布流水线；保留旧仓库路径的跳转。
4. 经发布授权后发布新包，验收官方 npm、镜像与全新安装。然后把带 `previousNpm` 的市场条目切到新包。同步 README 的稳定版徽章、安装示例和下载入口，再从旧安装做一次线上迁移。期间保留旧包，不要求未迁移用户卸载。

## 复现 DSH Web 验收

使用公开 v0.7.1 的原始 npm 压缩包、从本分支构建的新包，以及独立的 DSH Web 配置。测试从本机只读 npm 测试源提供这两个包，模拟市场条目的 `previousNpm`，调用真实市场迁移接口并重启宿主。测试不发布包，不访问已有用户的配置。宿主为 DSH Web 0.2.2-rc.5，市场插件为 dshmarket 1.86.1。

```sh
npm pack @ftshare-lab/dsh-kline@0.7.1 --pack-destination "$TMPDIR"
node scripts/build-release-package.mjs "$TMPDIR/superkline-test.tgz"
node scripts/smoke-superkline-migration.mjs "$TMPDIR/ftshare-lab-dsh-kline-0.7.1.tgz" "$TMPDIR/superkline-test.tgz"
```

`DSH_KLINE_TEST_DSH_BIN` 指向宿主的 `lib/bin.js`，`DSH_KLINE_TEST_VENV` 指向安装了项目 Python 依赖的虚拟环境。设置 `SUPERKLINE_TEST_PLAYWRIGHT` 为 Playwright 模块路径，并用 `SUPERKLINE_TEST_CHROME` 指定 Chromium 可执行文件，可同时执行浏览器验收。

2026-12-10 本地验收通过。市场的更新检查为已安装的旧包返回了迁移目标 `superkline`。确认迁移并重启后，两个分组、三只自选的完整记录与顺序一致；测试用行情源配置文件摘要未变，新版能读到配置。宿主只注册了新版，旧包已从该配置的直接依赖中移除。浏览器验收使用同一地址和浏览器上下文检查深色主题、涨跌颜色、欢迎页状态和自选侧栏。该流程覆盖 DSH Web；DSH Desktop 仍需独立验收。

## English

Existing users can stay on the published v0.7.1 package until the new package and catalog entry are live. For npm installations managed by the DSH market, confirm the source migration there and restart the same host profile. No manual uninstall or second installation is required. A plain npm update cannot switch package names. Codex keeps its existing installation identity, `ft-kline@ftshare`. Local checkouts and archive installs are outside the DSH market migration test.

The smoke test above uses the released old package, a locally built candidate, an isolated DSH Web profile, and the real market migration handler. It compares watchlists and provider configuration across a restart. Its optional browser checks cover theme, price colors, onboarding and the watchlist panel at the same origin. Desktop migration requires a separate acceptance run.
