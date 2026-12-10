# FT K-Line · 非凸 K 线助手

**Free market data** to get started in **DeepSeek Harness** and **Codex**. Analyze, draw, and revise charts through natural language, or pick anchors on the chart yourself.

Free market data covers selected A-share, Hong Kong and US historical daily charts and index quotes, depending on the public source. [Get a free FtShare key](https://ftai.chat/api-keys?utm_source=dsh_kline&utm_medium=AI&utm_campaign=dsh&utm_content=readme-en) to connect the plugin; coverage, periods and quotas depend on the API and account permissions.

[简体中文](README.md) · English

[![Cross-platform tests](https://github.com/FTShare-Lab/dsh_kline/actions/workflows/install.yml/badge.svg?branch=main)](https://github.com/FTShare-Lab/dsh_kline/actions/workflows/install.yml) [![npm](https://img.shields.io/npm/v/%40ftshare-lab%2Fdsh-kline?label=npm)](https://ft-kline-links.zippymarshmallow.chatgpt.site/go/npm?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-npm-badge-en) [![npm monthly downloads](https://img.shields.io/npm/dm/%40ftshare-lab%2Fdsh-kline?label=downloads%2Fmonth)](https://ft-kline-links.zippymarshmallow.chatgpt.site/go/npm?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-npm-badge-en) [![Latest release](https://img.shields.io/github/v/release/FTShare-Lab/dsh_kline?label=Release)](https://ft-kline-links.zippymarshmallow.chatgpt.site/go/release?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-release-badge-en) [![MIT](https://img.shields.io/github/license/FTShare-Lab/dsh_kline)](LICENSE)

[Drawing tools](#supported-drawing-tools) · [ABC and channel examples](#natural-language-drawing-in-action) · [Drawing workbench](#drawing-workbench-and-price-patterns) · [Market and comparison](#market-overview-and-chart-comparison) · [Install](#install) · [Community](#community-and-feedback) · [Documentation](#documentation)

Current GitHub release: **v0.7.1**. npm package: **`@ftshare-lab/dsh-kline`**. Drawings appear directly and remain when the controls are closed. Switch candidates, continue editing, or clear them yourself.

[Installation and downloads](https://ft-kline-links.zippymarshmallow.chatgpt.site/?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-install-en) · For DSH and Codex.

## In development (unreleased)

Inspect a watchlist group as a dated MA/RSI table without changing the chart. Save drawing recipes, recalculate them on another symbol, and undo a box plus its two boundary levels as one group. DeepSeek Harness can monitor one-shot price alerts while its local service runs, even with the chart closed; exit or sleep stops checks. Sampled public quotes may miss brief touches. Codex shares inspection and template calculations; templates last for the current MCP session and background alerts are unavailable after App closure.

See [workflow and upgrade boundaries](docs/watchlist-workflows.md). Development package: `0.8.0-dev.20261210.5`; stable release remains `0.7.1`.

## This update: concise settings for both hosts

Settings are grouped into getting started, appearance, and help & updates. Shorter guidance distinguishes **DeepSeek Harness** from **Codex**. Codex shows session-only key and data-retention guidance that stays correct after language changes; DeepSeek Harness keeps runtime checks and optional local key storage.

Refreshing while first-run dependencies are preparing no longer skips the welcome page. Free market data coverage depends on public sources, endpoints and account access. See [v0.7.1 release notes](docs/release-notes-v0.7.1.md) and [Startup help](docs/installation-troubleshooting.en.md).

## Drawing interactions (since v0.6.12)

- **Multiple drawings:** request several tools in one sentence or select **Multiple** in the drawing panel, up to 8 per task. Qualifying results appear together; tools without a candidate are reported separately.
- **Selection and editing:** select ordinary geometry, drag an anchor, or enter a price under **Edit**. Natural-language requests can change just one named ABC point while preserving its object and other anchors.
- **Undo and redo:** use the toolbar, `⌘/Ctrl+Z`, or `⌘/Ctrl+Shift+Z`. A drawing batch is one history step. Prices, indicators, and viewport are preserved; the latest 40 steps remain in this page session and do not survive a refresh.
- **Dates and visibility:** tool results supply exchange-local dates, including US daylight-saving changes. DSH distinguishes time overlap from geometry inside, partly clipped, or outside the plot. Labels, occlusion, and actual pixels are not automatically verified.

DSH acceptance covered a qualifying four-point SLV ABC, a single-point edit and undo, plus QQQ multi-drawing and batch undo/redo. Codex shares the drawing rules and passed runtime and package checks; its App UI was not exercised in this round. See [release acceptance](docs/release-acceptance-v0.6.12.md).

## Watchlist scans (in development, not released)

In DeepSeek Harness, ask to scan a watchlist group for MA and RSI without changing the chart. The model reads the watchlist, then calls read-only `scan_kline` in batches of up to 50 symbols. Repeated symbols are calculated once with input mappings retained; each result includes its data date, source, effective adjustment and any failure. Open a chart only for selected symbols. Codex also accepts an explicit symbol list for scanning.

Scans return technical measurements, without automatic buy rankings. Request detailed event histories only for selected symbols.

Tool text includes actual values. Long lists provide `result_pagination` with a `data_result_ref` and array path for `read_data_result`; reading another page does not fetch market data. Nine Count defaults to recent counts and completion events, with full marks available through pagination. Undo uses the original confirmed operation’s `history_session`, not the current view’s `context_ref`.

## Supported drawing tools

Chat and the chart panel use the same drawing capabilities. Automatic drawing uses the **latest closed daily bars already loaded in the current chart** and selects the newest qualifying candidate by default. You can also choose a candidate or specify dates and prices.

| Drawing tool | Automatic drawing | Manual anchors and natural-language control |
| --- | --- | --- |
| **Horizontal line** | Find recent high/low pivot price candidates | Specify a price or select a candle; use it as support, resistance, or a custom level |
| **Trend line** | Find a qualifying recent two-anchor move | Specify two times and prices; create or adjust the segment |
| **Parallel channel** | Find recent channel candidates | Select three anchors; adjust boundaries and the optional midpoint |
| **Range box** | Find recent ranges meeting boundary-contact and drift rules | Select the interval and upper/lower boundaries; edit the name, color, and fill |
| **Fibonacci retracement** | Find anchors from recent swings | Specify endpoints and ratios; edit or remove the group together |
| **ABC swing / wave labels** | Find 0/A/B/C swing candidates meeting geometric rules | Pick anchors or have the host verify them before drawing; revise a named point |
| **Double top** | Identify the structure and its subsequent state | Supply structural anchors, subject to the same recognition rules |
| **Double bottom** | Identify the structure and its subsequent state | Supply structural anchors, subject to the same recognition rules |
| **Head and shoulders top** | Identify shoulders, head, and neckline | Supply five structural anchors and validate the pattern |
| **Head and shoulders bottom** | Identify the inverse structure and neckline | Supply five structural anchors and validate the pattern |
| **Platform breakout / failure** | Freeze range boundaries and mark pending, confirmed, or failed breakouts | Use a range box for a manually chosen interval; states come from price analysis |
| **Nine Count** | Display upward/downward 1–9 counts and update with chart data | Counts are calculated from prices; adjust the display range and style |

**ABC candidates and labels are not a complete Elliott-wave recognizer.** Price patterns and Nine Count currently support closed daily bars for A-share, Hong Kong, and US stocks. When no candidate qualifies, the tool explains that instead of forcing a drawing.

### Indicators and additional annotations

- **Indicator panel:** SMA, EMA, VOL, MACD, KDJ, RSI, BOLL, ATR, and VWAP. Selected SMA/EMA/BOLL results can also be added as independent objects through the host.
- **Chat-driven annotations:** text, numbers, arrows, diamonds, and labeled polylines. Continue editing by object name or named point.
- **Advanced tool interfaces:** conditional price series, price bands, and conditional sticks. See [function and drawing coverage](docs/chart-functions.md) for inputs, display behavior, and limits.
- **Object management:** create, select, drag ordinary geometry anchors, rename, recolor, delete, undo, and redo; multiple objects can coexist on one chart. The 201 TA-Lib functions support queries and calculations; only implemented drawing and indicator families can be put on the chart.

## Natural-language drawing in action

### Verify an ABC candidate, then draw its anchors

DeepSeek checks Wolong Electric's four 0/A/B/C anchors against daily candles before drawing through the plugin. The full capture preserves both the conversation and the visible result.

[![Natural-language ABC drawing: the conversation verifies four anchors while the daily chart displays the 0/A/B/C polyline and labels](docs/images/natural-language-abc-wolong-2026-10-27.png)](docs/images/natural-language-abc-wolong-2026-10-27.png)

### Continue by adding a descending channel

A follow-up request adds parallel channel boundaries after the host checks their anchors. The existing ABC labels remain on the same chart.

[![Natural-language descending channel: the daily chart retains its ABC labels and adds the channel boundaries](docs/images/natural-language-descending-channel-wolong-2026-10-27.png)](docs/images/natural-language-descending-channel-wolong-2026-10-27.png)

The two full captures above are from October 27, 2026 and retain the conversation and interface from that session. Click an image for its original resolution; current drawing controls are described below.

Example requests:

```text
Draw ABC and a descending channel on the current daily chart; explain any tool without a qualifying candidate.
Change only point C of the selected ABC to 48, keeping its date and other anchors unchanged.
Undo that edit.
Open Wolong Electric's daily chart. Verify a recent ABC swing candidate and draw it if it qualifies.
Add a descending channel to the same chart, keeping the ABC labels.
Draw the newest qualifying double bottom and explain its current state.
Show Nine Count for the latest 30 closed daily bars.
Make “Key support” blue and move it to 30.8.
```

An analysis request returns analysis. An explicit drawing request puts the result on the chart. Specified anchors and candidate choices take priority.

## Drawing workbench and price patterns

Open **Draw** → select a tool → **Draw now**. Choose **Multiple** to request several tools together. Use **Pick anchors manually** to select your own points and **Settings** to adjust parameters. Drawings appear directly, without a separate save step. Closing or collapsing the controls preserves them; **Clear** is inside the drawing panel.

### Range formation, breakout, and failure states

MSFT daily example: the range forms from August 28 to September 25, with an upward breakout confirmed on October 6. The chart shows its boundaries and actual confirmation date; subsequent prices do not enlarge the frozen range.

[![MSFT daily platform range with its upward breakout confirmation date](docs/images/platform-breakout-msft-v0.6.9.png)](docs/images/platform-breakout-msft-v0.6.9.png)

Double tops/bottoms and head-and-shoulders patterns likewise show necklines and candidate, confirmation, or failure states. Nine Count displays individual counts; it does not include a full DeMARK 13 Countdown. See [pattern rules](docs/price-pattern-rules-v1.md).

## Market overview and chart comparison

### Put comparison lines in the main candlestick chart

Search for stocks, indices, or ETFs and overlay their price-performance lines behind the main chart. The primary symbol retains its candles and indicators. Hide or remove comparison lines independently.

[![Shanghai Composite candles with CSI 300 and ChiNext comparison lines](docs/images/main-chart-comparison-v0.6.9.png)](docs/images/main-chart-comparison-v0.6.9.png)

*Lines use a common normalization baseline to compare cumulative percentage changes. They do not compare raw prices across symbols or calculate technical indicators for the comparison lines.*

### Market overview

Browse major A-share, Hong Kong, and US indices, sector rankings, and unusual-trading lists. Select a symbol to continue in its chart and research panels.

[![Market overview with major indices, sector rankings, and unusual trading](docs/images/market-overview-v0.6.9.png)](docs/images/market-overview-v0.6.9.png)

The market, comparison, and MSFT platform captures preserve native Retina pixels as lossless PNGs. Prices are snapshots from capture time.

## Levels, review, and research

| Feature | What it does |
| --- | --- |
| **Support and resistance** | Analyze reference prices in Levels, add custom levels, and draw them on the current chart |
| **Interval review** | Inspect interval returns and drawdown alongside the chart |
| **News and company information** | Read symbol news, company information, and research panels, subject to source coverage and permissions |
| **Watchlists and groups** | Save, group, sort, import, and open symbols in batches; DSH retains these across conversations |

## Install

Supports macOS, Linux, and native Windows. First launch downloads dependencies and may take several minutes.

**The plugin does not install Python itself.** Any working Python 3.11+ (including 3.12 or 3.13) can be used; a separate 3.11 installation is unnecessary. The plugin creates an isolated environment and installs its dependencies. On Windows it also tries a standard host-provided Python with `venv/ensurepip`. If none is usable, the plugin package may install but its quote, indicator, and drawing backend cannot start. Registering with FTShare or entering a key does not fix a missing interpreter. Install [Python 3.11+](https://www.python.org/downloads/) and restart Desktop; see [startup troubleshooting](docs/installation-troubleshooting.en.md#python-runtime).

### DeepSeek Harness

Supports DSH `>=0.1.5-rc.2 <0.3.0-0`, with **Node.js 22.19+** and **Python 3.11+**. Continuous installation checks cover `0.1.5-rc.2`, `0.2.2-rc.5`, and `0.2.3-alpha.3`; other versions within the range have not each been tested.

**Desktop:** Open **Plugins → Plugin Market** inside DeepSeek Harness and search for `dsh_kline` to install or update. Alternatively, enter `@ftshare-lab/dsh-kline` through **Add plugin**. The app manages its Desktop profile; the `--profile web` commands below install into a separate Web profile.

**Standalone DSH Web:** Install DSH Web, then run:

```bash
dsh plugin --profile web add @ftshare-lab/dsh-kline@0.7.1
```

GitHub installation is also available:

```bash
dsh plugin --profile web add github:FTShare-Lab/dsh_kline
```

You can also find `dsh_kline` in the plugin marketplace. Its version and download information depend on catalog synchronization. See the [npm package](https://ft-kline-links.zippymarshmallow.chatgpt.site/go/npm?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-npm-badge-en) for the published version; downloads are not unique installations.

[![dsh_kline installation and update entry in the plugin marketplace](docs/images/dsh-market.png)](docs/images/dsh-market.png)

After enabling it, click **K** or request analysis in chat. Newer DSH versions provide native right-sidebar tabs without Better Sidebar. Choose **UI → Workspace tab**, or continue using the classic K sidebar. v0.6.10's native auto-open was tested on DSH 0.2.1-rc.5, a prerelease host.

**Financial workbench bundle:** [FT Financial Workbench](https://github.com/FTShare-Lab/dsh-plugin-fft-bundle?utm_source=dsh_kline&utm_medium=github&utm_campaign=ftshare-ecosystem&utm_content=readme-bundle-en) integrates this plugin as a dependency, alongside FTShare data tools, inline charts, and A-share/commodity-futures paper trading. Follow the bundle's component-management instructions and avoid adding a second K-Line instance to the same DSH profile. See its repository for supported host and component versions.

### Codex

Install a plugin-capable Codex, Git, **Node.js 22.19+**, and **Python 3.11+**:

```bash
codex plugin marketplace add FTShare-Lab/dsh_kline --ref main
codex plugin add ft-kline@ftshare
```

Reopen Codex and ask “Open China Merchants Bank's daily chart.” FTShare is this project's public GitHub plugin source.

| Host | Interactive chart and manual drawing | Chat-driven drawing | Quotes and structured analysis |
| --- | --- | --- | --- |
| DSH Web | Yes | Yes | Yes |
| Codex Desktop | Inside an App card | Yes | Yes |
| Codex CLI | No canvas | No chart writes | Yes |

See the [complete guide](docs/guide.en.md) for pinned archives, updates, migration, and startup troubleshooting. For missing lockfile entries or pnpm policy errors, use the [read-only log diagnostic and recovery guide](docs/installation-troubleshooting.en.md); it does not modify profiles.

## Data and scope

- **Sources:** [Get a free FTShare key](https://ftai.chat/api-keys?utm_source=dsh_kline&utm_medium=AI&utm_campaign=dsh&utm_content=readme-en), or open the website from “FtShare” in the chart header. Under Settings → FTShare configuration, sign in or register, obtain a key, then paste it and test the connection. Without a key, selected A-share, Hong Kong, US, and index historical daily sources may be available; coverage depends on the public provider.
- **Permissions and periods:** minute bars, news, and company information depend on the source and permissions. Automatic drawing, patterns, and Nine Count currently use loaded, closed daily bars for A-share, Hong Kong, and US stocks.
- **Editing:** drawings use real candles in the current chart. Unknown sources, expired results, or ambiguous active views stop edits with an explanation. Ordinary geometry supports selection, dragging, and undo. Recognized patterns, Nine Count, and calculated series retain their computed structure and do not expose arbitrary anchor dragging.
- **Retention:** DSH watchlists and groups persist across conversations. Codex charts, watchlists, and temporary App keys remain in the current connection's memory and do not inherit DSH settings. Drawing recovery across service restarts is not guaranteed.

Market data may be delayed. Patterns and counts support research and review, without guaranteed trading returns. See [key-less coverage](docs/anonymous-market-support.md) and [free Hong Kong/US daily sources](docs/free-foreign-daily.md).

## Community and feedback

**WeChat group: DSH 金融工作台插件讨论三群** (Chinese-language). Discuss K-Line drawing and financial-workbench setup and usage. Track bugs and feature requests through [GitHub Issues](https://github.com/FTShare-Lab/dsh_kline/issues?utm_source=dsh_kline&utm_medium=github&utm_campaign=community&utm_content=readme-issues-en).

According to the contributor, this invitation is valid until **2026-12-14**; WeChat's prompt takes precedence. If it expires or joining fails, request an updated code through Issues. Click the image for its original resolution.

<a href="docs/images/wechat-community.jpg"><img src="docs/images/wechat-community.jpg" alt="WeChat invitation for DSH 金融工作台插件讨论三群" width="360"></a>

## Documentation

| Topic | Link |
| --- | --- |
| Install, updates, keys, troubleshooting | [Complete guide](docs/guide.en.md) |
| Automatic drawing and extension | [Shared drawing architecture](docs/automatic-drawing.md) |
| Pattern definitions and real samples | [Rules](docs/price-pattern-rules-v1.md) · [Samples](docs/price-pattern-samples-v1.md) |
| Technical functions and advanced annotations | [Function and drawing coverage](docs/chart-functions.md) |
| Host and provider integration | [Embedding](docs/embedding.md) · [Provider adaptation](docs/provider-adaptation.md) |
| DSH route authentication and older hosts | [Host authentication](docs/host-route-authentication.md) |
| Website links and attribution | [UTM details](docs/utm-attribution.md) |
| Releases and acceptance | [Changelog](CHANGELOG.md) · [v0.7.1 release notes](docs/release-notes-v0.7.1.md) · [Acceptance](docs/release-acceptance-v0.7.1.md) |

[MIT License](LICENSE) · [Frontend provenance](PROVENANCE.md) · [GitHub Releases](https://ft-kline-links.zippymarshmallow.chatgpt.site/go/release?utm_source=dsh_kline&utm_medium=github&utm_campaign=evergreen&utm_content=readme-release-badge-en)
