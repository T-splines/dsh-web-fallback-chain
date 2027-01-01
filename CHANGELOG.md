# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.2.12] - 2027-01-01

> **English summary** — Declares compatibility with DeepSeek Harness `0.4.0` (`engines.dsh`, `@deepseek-ai/dsh-web`, and `@deepseek-ai/dsh-credentials` widened to `>=0.2.1-0 <0.4.1-0`, stopping before `0.4.1-alpha.1`) and verifies all 173 unit tests plus isolated DSH `0.4.0-rc.2` install/load smoke checks.

### 兼容与验证

- **声明兼容 DSH `0.4.0`（基于 `0.4.0-rc.2` 实测）**：将 `engines.dsh` 与 `peerDependencies` 中 `@deepseek-ai/dsh-web`、`@deepseek-ai/dsh-credentials` 的上限放宽至 `<0.4.1-0`（覆盖 `0.4.0-rc.2` 及 `0.4.0` 正式版，并在未验证的 `0.4.1-alpha.1` 分支前安全截断）。
- **验证**：全部 **173/173** 单元测试通过，在隔离 DSH `0.4.0-rc.2` 宿主中完成 `dsh plugin add` 安装与配置加载冒烟验证（零报错、零未激活条目）。

## [0.2.11] - 2026-12-14

> **English summary** — Declares compatibility with DeepSeek Harness `0.3.x` (`engines.dsh`, `@deepseek-ai/dsh-web`, and `@deepseek-ai/dsh-credentials` widened to `>=0.2.1-0 <0.4.0-0`) and verifies all 173 unit tests and dark/light host UI checks against `0.3.0-rc.2`.

### 兼容与验证

- **声明兼容 DSH `0.3.x`**：放宽 `engines.dsh` 与 `peerDependencies` 中 `@deepseek-ai/dsh-web`、`@deepseek-ai/dsh-credentials` 上限至 `<0.4.0-0`（适配 `0.3.0-rc.2`）。
- **真宿主回归验证**：在独立隔离的 DSH `0.3.0-rc.2` 宿主环境中跑通全部 **173/173** 单元测试及 Playwright 深/浅双主题 UI 校验（零缺失 token、零溢出、零控制台报错）。

## [0.2.10] - 2026-12-11

> **English summary** — Ensures `capSources()` sets `truncated: true` whenever it trims search results or snippets so callers accurately observe truncation even when the upstream provider reported `truncated: false`.

### 修复

- **修正 `capSources()` 截断标记丢失**：当搜索结果条数或摘要被 `capSources()` 裁剪（`changed === true`）但上游返回 `truncated: false` 时，现正确返回 `truncated: true`，并补充回归单元测试（全部 **173/173** 单元测试通过）。

## [0.2.9] - 2026-12-06

> **English summary** — Integrates DSH's built-in `deepseek-official` server-side search provider (`web_search_20250305` via Anthropic-compatible Messages API, no per-search charge since 2026-11-18, works with either a DeepSeek account sign-in or `DEEPSEEK_API_KEY`) into the free tier of the search fallback ladder (`deepseek-search-rich → deepseek-official → anysearch → tavily`). Also teaches `runSearchChain()` and `search-chain.ready()` to respect async `provider.ready(llmProvider)` so unconfigured external providers are skipped cleanly without throwing.

### 新增与优化

- **接入 DeepSeek 服务端免次费搜索（`deepseek-official`）**：
  - 依据 DeepSeek API 2026-11-18 计费调整，通过模型服务端触发的 `web_search`（DSH 内置 `deepseek-official`）工具调用本身免次费（仅计额外模型上下文 Token），且**无论是否登录 DeepSeek 账号，只要配置了 `DEEPSEEK_API_KEY` 指向官方端点即可自动触发**；而直调 `/v1/tools/search` 的 `deepseek-search-rich` 仍按次计费（5 元/千次）。
  - 在策略元数据 `DEFAULTS` 中正式登记 `deepseek-official`（`cost: 'free'`），默认搜索梯队更新为 `deepseek-search-rich → deepseek-official → anysearch → tavily`：开启「仅使用免费工具」时自动跳过收费 REST 档，优先走免次费的 `deepseek-official`，不可用或无凭据时无缝回退至 `anysearch` → `tavily`。
  - 设置页搜索梯队、计费覆盖列表与 `DEEPSEEK_API_KEY` 提示文案同步更新。
- **支持宿主异步 `provider.ready(llmProvider)` 凭据检查**：
  - DSH 内置 `deepseek-official` 的同步 `available()` 恒为 `true`，真正凭据存在性由异步 `ready(llmProvider)` 返回。`runSearchChain()` 与 `search-chain.ready()` 现均尊重 `ready()`，无 DeepSeek 凭据时直接跳过该档（记为 `WEB_PROVIDER_CREDENTIAL_MISSING`），避免白跑一次失败请求。

### 测试

- 新增 2 条 `ready()` 凭据跳过与委托回归测试，全部 **173/173** 单元测试通过。
- 通过真实宿主 Playwright 暗/浅双主题视觉验收（零缺失 token、零水平溢出、零控制台错误）。

## [0.2.8] - 2026-12-06

> **English summary** — Fixes four P0 runtime and settings-UI bugs: UI-saved API keys in `ctx.credentials` now warm and refresh the sync availability cache (`credentialSource`), `defaultMode` actually applies to unclassified URLs and search queries instead of being shadowed by a hard-coded `'brief'` default, `callJson()` keeps `response.text()` inside the timeout guard and distinguishes external aborts from timeouts, and the settings card accepts `minBodyChars = 0` while properly tracking, discarding, and disposing staged credential drafts. Also polishes the Web UI settings card styling (framed toggle cards, bordered fallback ladders, visible reorder arrows, two-column mount grid) with automated dark/light Playwright visual verification, and adopts the shared OIDC `publish.yml` workflow.

### 修复

- **【严重】UI 保存的 API 密钥未同步进可用性缓存（`credentialSource`）。**
  此前在插件设置页中写入的密钥存入 `ctx.credentials` 后，同步 `available()` 仅检查环境变量与首次缓存，导致不重启宿主时该档仍被判为不可用。现构造时自动预热 `cachedStoreValue`，并在 `peek()` 中按 5 秒间隔惰性刷新、`resolve()` 时回写缓存。
- **【严重】`defaultMode` 配置被硬编码 `'brief'` 遮蔽。**
  此前 `classifyFetch`/`classifySearch` 对未命中规则的 URL 或查询直接返回 `'brief'`，使 `resolveOrder()` 永远走不到用户配置的 `defaultMode`。现拆分内部 `detectFetchMode`/`detectSearchMode`（未命中时返回 `undefined`），对外导出函数保持向后兼容，同时让 `defaultMode` 真正生效。
- **【严重】`callJson()` 读取响应体脱离超时保护，且外部取消误报超时。**
  将 `await response.text()` 移入 `try/finally` 超时清理块内，并独立记录 `didTimeout`，使外部 `AbortSignal` 取消准确归类为 `WEB_PROVIDER_UNAVAILABLE`（`cancelled`）而非 `WEB_FETCH_TIMEOUT`。
- **【严重】设置页 `minBodyChars` 拒绝 `0` 且密钥草稿脏态/丢弃/销毁未联动。**
  为 `minBodyChars` 支持 `{ allowZero: true }`；`CardController.projection()` 现暴露 `credentialDrafts` 并合并 `bridge.dirty`，`discard()` 与 `dispose()` 同步清理与释放密钥桥接状态。

### 界面与体验

- **设置页视觉与排版升级（暗色 / 浅色双主题）**：为开关项增加卡片边框与悬浮层级、为抓取/搜索回退梯队增加容器外框与清晰分隔、将上下排序箭头调整为柔和可见（悬浮高亮）、挂载区改为两列网格布局并统一 `box-sizing`，经真实宿主 Playwright 暗/浅双主题截图验证零缺失 token、零水平溢出、零控制台报错。
- `package.json` 的 `description` 改为**中文优先**（`中文主句。English sentence.`）。

### 测试与工程

- 新增 5 个针对上述 4 项 P0 缺陷的回归单元测试，全部 **171/171** 通过。
- 新增 `npm run test:ui`（`scripts/ui-test.mjs` + `scripts/ui-shot.mjs`），支持真实宿主暗/浅双主题自动化视觉回归检查。
- 采用与其他 `@magic6/dsh-*` 仓库一致的 OIDC 安全发布工作流（`publish.yml`）。

## [0.2.7] — 2026-12-05

> **English summary** — This release fixes two defects that made the plugin broken *as
> installed* under its default configuration. It registered four search providers against
> `ctx.web` — a seam that selects exactly one provider per capability — and never pinned
> `searchProvider`, so the first `web_search` threw `WEB_PROVIDER_AMBIGUOUS` on any
> deployment whose model route is not a DeepSeek route. Separately, `freeOnly: true` (on by
> default) dropped the only usable search leg on deployments that have just
> `DEEPSEEK_API_KEY`, leaving `web_search` dead on a fresh install with a working key. The
> bundle now pins both halves of the seam, and the cost filter now yields when nothing free
> can serve. 0.2.0–0.2.6 are on npm and will not be overwritten; upgrading to 0.2.7 gets
> both fixes, and an existing `- id: web` row in your profile keeps working and takes
> precedence over the bundle default. Verified on macOS, Win11 and Linux CI, 166/166 each.

**这是一个「装了就能用」的修复版本。** 0.2.0 到 0.2.6 期间，本插件在**默认配置下装完是坏的**：
它注册了 provider，却从没接管 `ctx.web` 那个单槽，于是第一次 `web_search` 直接报错。
我们在此明确承认这一点——此前把「用户需要自己去 profile 里钉 provider」写进了 README，
把它当成了部署步骤；那不是部署步骤，那是插件没做完自己该做的事。

### 修复

- **【严重】装完 `web_search` 直接不可用（`WEB_PROVIDER_AMBIGUOUS`）。**
  `ctx.web` 是注册表，但每个能力只选**一个** provider；有多个可用且没有显式钉住时它拒绝猜。
  本插件一次注册四个搜索档（`deepseek-search-rich` / `anysearch` / `tavily` / `search-chain`），
  却没有在 bundle 层钉 `searchProvider`。seam 唯一的内建偏好（`deepseek-official`）只对
  `deepseek-official` / `deepseek-account` 模型路由生效，**任何走其它路由的部署**
  （例如用 `llm-fallback` 或第三方 provider 的）都会直接撞上歧义错误。实测报错：

  ```
  multiple usable web providers are registered
  (deepseek-official, deepseek-search-rich, anysearch, tavily, search-chain);
  configure one explicitly
  ```

  现在 bundle 自带的 `cordis.patch.yml` 同时钉住搜索与抓取两侧，装完即用。

- **【严重】只配 `DEEPSEEK_API_KEY` 的部署装完也搜不了。**
  `freeOnly: true`（默认开）按「是否计费」过滤，只配 DeepSeek key 的部署里唯一可用的搜索档
  恰好是计费档 → 被滤掉 → 链报 `WEB_PROVIDER_UNAVAILABLE`。而 README 明确承诺
  「`DEEPSEEK_API_KEY`、`ANYSEARCH_API_KEY`、`TAVILY_API_KEY` 中至少一个」即可工作。
  现在成本过滤有了下限：**没有任何免费档可用时，放行可用的付费档**，并在宿主日志记一行
  说明。费用是偏好，可用性不是。

- **抓取侧同一处漏做**。只钉 `searchProvider` 而不管 `fetchProvider` 是不行的：loader 补丁
  是**整体替换** `config`，只写一个键会把 base 的 `fetchProvider: http` 一起抹掉，抓取侧
  随即报同一个歧义错误。两侧必须一起写，bundle 现在一起写。

### 测试

- 新增 4 个回归测试钉住上述两个 bug：bundle 补丁必须同时钉两侧；只有计费档可用时必须放行
  且标记为 `relaxed`；有免费档可用时偏好仍然生效；不能凭空造出顺序。
- 这些测试在修复前的源码上**确认会失败**（不是空转）。
- 三个平台实际跑过：**macOS 166/166、Win11 166/166、Linux（CI）**。

### 已知的历史包袱

- 0.2.0–0.2.6 已发布在 npm，不会覆盖。升级到 0.2.7 即可自动获得修复；升级后 profile 里
  原有的 `- id: web` 仍然有效且优先于 bundle 默认值，**不需要删**。
- 如果你从旧版升级且当时照 README 钉过 provider，那么你其实一直在「手工绕过一个插件的
  缺陷」。这个版本之后你可以把那行删掉了。

### 文档

- README（中英双份）的安装章节改为「装完即用」，把手工钉 provider 从**必需步骤**降级为
  **可选覆盖**，并说明整体替换语义与两侧必须同写的理由。

## [Unreleased]

### 文档

- `package.json` 的 `description` 改为**中文优先**（`中文主句。English sentence.` 这种写法）。
  这一行是 npm 列表页和插件市场卡片上显示的内容，也是用户点进 README **之前**看到的唯一
  一句话——此前它是纯英文，而 README 早已是中文优先，于是中文用户第一眼看到的是英文。
  DSH 插件的主要用户是中文用户，中文是主体，英文只能作为附加。

### Changed

- `publish.yml` is now the shared release workflow, byte-identical across the three
  `@magic6/dsh-*` repositories (`contents: write`, GitHub Release step gated on tests +
  version gate + version present on npm). CONTRIBUTING gained a Releasing section.

## [0.2.6] - 2026-11-25

### Documentation

- README (both languages) now carries a **tested platforms** table (macOS, Windows,
  Linux — each with the actual pass count) and a **reporting a problem** section.
- `.github/ISSUE_TEMPLATE/` added: `bug_report.yml` (asks for the provider's HTTP
  status and body) and `config_question.yml`.

## [0.2.5] - 2026-11-22

### Fixed

- Host compatibility range now includes DSH `0.2.1-rc.x` as well as `0.2.2-rc.x`.
  DSH 0.2.1 rejects `engines.dsh >=0.2.2-0`, so the previous manifest blocked
  installation even though the plugin runs on 0.2.1.
- README: state the supported DSH versions.
## [0.2.4] - 2026-11-16

### Fixed

- Bundle entry and client module identities now use the scoped npm package name,
  so the installed package resolves at runtime and its settings page pairs with
  the correct plugin row.

## [0.2.3] - 2026-11-16

### Changed

- npm package renamed to `@magic6/dsh-web-fallback-chain`; npm requires a scoped
  package for the first automated publish.
- README: update the npm installation command.

## [0.2.2] - 2026-11-16

### Added

- npm distribution: install with `dsh plugin --profile web add dsh-web-fallback-chain`.

### Changed

- README: document npm installation and use absolute links for the language switch.

## [0.2.1] - 2026-11-16

### Changed

- README: add a visible English / Simplified Chinese language switch.

## [0.2.0] - 2026-11-16

First public release.

### Changed

- Package and repository renamed to `dsh-web-fallback-chain`. The mounted entry id
  remains `web-fallback` so existing profile patches keep working.
- README rewritten with the measured ranking, free-only semantics, installation and
  configuration reference. Added a Chinese translation.
- Added CI, security policy and contribution guide.

### Verified

- `npm test`: 162 passing, 0 failing.
- Settings client rendered through `vm` with a fake module loader (see
  `test/client-render.test.js`).

Earlier internal versions (0.1.x) are preserved in the private development history.
