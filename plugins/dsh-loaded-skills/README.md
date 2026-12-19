# 已加载 skill（DSH 会话面板插件）

在会话面板注册 `conversation.session.panel.section` 的 `loaded-skills` 分栏，显示当前会话真实加载过的 skill。

源码仓库：[Icms99/dsh-local-extensions · plugins/dsh-loaded-skills](https://github.com/Icms99/dsh-local-extensions/tree/main/plugins/dsh-loaded-skills)。

## 数据规则

- 只累计两类已提交的会话事件：
  1. `skill` 工具调用有非错误结果，且结果正文包含 `<skill_content name="…">`；
  2. `user/message` 的 `source.kind` 为 `skill-invocation`（用户直接输入 `/name` 时的正文注入，不经过 `skill` 工具）。
- 可用 skill 目录提醒、用户口头提到 skill 名、失败的工具调用都不计入。
- 同一 skill 只显示一行：每行显示最近加载时间（当天 `HH:mm`，跨天带日期）；重复加载另显示次数徽标（如 `×3`，单次不额外显示 `×1`；准确次数和完整日期时间在行按钮的 `aria-label`/`title` 中）。为与对话里的 skill 工具卡片顺序一致，有 `skill` 工具调用的按首次工具调用排序，纯显式注入的 skill 随后按首次加载排序。
- 点击一行会定位到最近一次加载对应的对话记录。若目标在工作窗口之外，会逐页调用宿主既有的 `loadOlder()`，找到并展开被折叠的卡片后滚动到视野内。
- 定位中状态通过 `aria-live` 播报并用 `aria-disabled` 阻止连点，不把行从键盘焦点顺序里禁用；成功会聚焦原调用卡片，失败则保留触发行焦点并显示本地化提示。
- 没有任何加载记录的会话不会显示分栏（组件返回 `null`，宿主同时隐藏空分栏标题）。

## 重新打开旧会话

数据来自 Host 的会话投影 `loadedSkillHistory`，它从完整会话日志纯函数折叠，并持久化在宿主自己的投影缓存中；Client 只读取投影。重新打开旧会话、项目重开或页面刷新都不需要重新积累记录。若插件安装/启用晚于某个已打开的会话，分栏挂载时会调用宿主公开的 `sessions.refreshProjections(sessionId)` 补拉该会话的投影基线，然后自动重绘，不需要重新生成数据。

## 安装

1. 克隆 `https://github.com/Icms99/dsh-local-extensions.git`。
2. 在 DSH 打开 **插件 → 添加插件**，选择克隆目录下的 `plugins/dsh-loaded-skills`。
3. 或者在可调用 `plugin_manager` 的会话里，用 `install_bundle` 指向这个目录的绝对路径。
4. 按提示重载或重启并刷新 DSH，然后打开一个有 skill 加载历史的会话。

这是一个 Host + Client 的 `web` bundle，兼容声明为 `engines.dsh = ^0.3.0-rc.3`；当前已在 DSH 0.3.0-rc.3 上安装并启用。

## 文件

- `index.js`：Host 端，注册投影。
- `lib/fold.js`：投影状态、客户端视图与校验；无外部依赖。
- `client.js`：浏览器端，注册会话面板分栏并实现点击定位。
- `cordis.patch.yml`：把 Host 行插入 DSH 组合。
- `locale/`：插件管理器的中英文标题与说明；`icon.svg`：原创图标。
- `tests/`：纯函数折叠测试、manifest/运行文件测试和一份**合成**会话夹具。

## 验证与维护

1. 在本目录运行 `node --test`，覆盖日志折叠、清单/资源和 Client 语法测试。
2. 通过 DSH 的插件管理器安装/重载本目录；刷新页面后打开一个有 skill 调用历史的会话。
3. 展开会话面板，核对每个 skill 一行、次数/时间正确，点击一行应能看到原调用卡片。

测试夹具 `tests/fixtures/session-synthetic.json` 是人工构造的合成数据，不包含真实会话日志、私人对话或真实调用 ID。修改夹具时不要加入从本机会话导出的内容。

改完整日志的识别规则或状态字段时，提升 `LOADED_SKILLS_STATE_VERSION` 并更新测试；只改文案/样式不需要。`engines.dsh` 在当前验证版本 `0.3.0-rc.3` 下声明，升级 DSH 后应重新验证再调整版本范围。

## 已知边界

- 点击定位依赖当前版本的 Chat 快照和无障碍控件属性（`data-chat-node-key`、`turn-process` 折叠按钮等）；将来 DSH 改 DOM 结构时需同步更新 `client.js`。
- 历史分页加载可能需要几秒，等待期间行会显示“正在定位…”，不会改动会话内容或向模型发消息。
- 若原会话记录仍在但对话窗口已经无法加载到对应卡片（例如被外部删除/替换），分栏显示日志中的真实记录，定位则给出明确错误提示。
