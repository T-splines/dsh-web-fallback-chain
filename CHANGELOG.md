# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
