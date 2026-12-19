# Icms99 · DSH 本地扩展

个人自研的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件与手写 skill 合集。这里只收本地自己开发或编写的内容，不放第三方插件安装包，也不复制上游源码。

## 内容

| 路径 | 类型 | 说明 |
| --- | --- | --- |
| [`plugins/dsh-codex-progress`](plugins/dsh-codex-progress/README.zh.md) | Host 插件 | 通过系统提示词让模型在工具调用前后做简洁的进度播报。 |
| [`plugins/dsh-loaded-skills`](plugins/dsh-loaded-skills/README.md) | Host + Client 插件 | 在会话面板显示当前会话真实加载过的 skill、次数和最近时间，并可定位到原加载记录。 |
| [`skills/resumable-work`](skills/resumable-work/SKILL.md) | Skill | 面向长任务、可迭代产物和中断恢复的四道门槛、任务契约、母版与进度记录规范。 |

基于上游的截图插件由独立 fork 维护：[Icms99/dsh-3-features-screenshot](https://github.com/Icms99/dsh-3-features-screenshot)。它的本地自研改动（预览确认、截图时隐藏 DSH、Windows 全局快捷键、剪贴板复制等）保留在那里，本仓库不重复保存一份源码。

## 安装插件

每个插件目录都是一个独立的 DSH bundle（`package.json`、`cordis.patch.yml` 与运行文件齐全），没有运行时依赖。

```powershell
git clone https://github.com/Icms99/dsh-local-extensions.git
```

然后把要用的插件目录作为本地 bundle 安装：

1. 在 DSH 打开 **插件 → 添加插件**，选择克隆目录下的 `plugins/dsh-codex-progress` 或 `plugins/dsh-loaded-skills`。
2. 或者在可调用 `plugin_manager` 的会话里，用 `install_bundle` 指向对应的绝对目录。
3. 按插件说明重载或重启 DSH。两个插件当前均已在 DSH `0.3.0-rc.3` 上安装并启用。

兼容范围以各自的 `package.json` 中 `engines.dsh` 为准。

## 安装 skill

把需要的目录复制到 DSH 的技能目录（默认是 `$DSH_HOME/skills/`，未自定义时即用户目录下的 `.dsh/skills/`），保留文件夹名并新建会话：

```powershell
Copy-Item -Recurse .\skills\resumable-work (Join-Path $env:DSH_HOME 'skills\resumable-work')
```

`resumable-work` 需要 `SKILL.md` 与 `references/progress-log-template.md` 同时存在。

## 验证

需要 Node.js 22 或更新版本；本仓库在 Node.js 24.22.3 上验证。测试不依赖 DSH 安装，也不访问网络。

```powershell
node --test
```

测试覆盖两个插件的 manifest/运行文件、纯函数折叠逻辑、Client 语法、skill 前置元数据与引用文件，并检查发布内容没有本机路径或真实会话标识。CI 使用同一命令。

测试夹具是合成会话，不含真实对话、调用 ID 或会话日志。个人 profile、`work/`、`release/` 与临时产物不进入仓库。

## 许可

除非子目录另有声明，本仓库内容采用 [MIT License](LICENSE)。
