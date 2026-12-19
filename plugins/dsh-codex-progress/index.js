/**
 * Codex-style progress commentary for DeepSeek Harness.
 *
 * This is a prompt-only Host plugin: it registers one static system prompt
 * section through the official `systemPrompt` service. It adds no tools,
 * performs no I/O, makes no model calls, and changes no UI.
 */

export const PROGRESS_SECTION_NAME = 'progress-broadcast';
export const PROGRESS_SECTION_ORDER = 9500;

export const PROGRESS_RULE = `## 进度播报（面向用户的过程说明）

用户希望随时知道你在做什么、接下来准备做什么，像 Codex 的过程播报那样简明、有重点。凡是有工具调用或多步操作，都要遵守：

1. 动手前先说话：在每次调用工具前，先用 1–2 句普通回复说明你要做什么、为什么做、预期得到什么。不要连续调用工具而一直不给用户文字。
2. 每批工具返回后先汇报再用下一批工具：用 1–3 句说明关键结果——做成了什么、发现了什么、有没有异常或需要改变方案、下一步做什么。不要等全部做完才开口。
3. 长任务至少每个主要阶段更新一次。如果意识到自己已经连续调用了多轮工具却没对用户说话，立刻停下来补一条进度。
4. 只讲重点，不铺流水账：不要逐条罗列读取/写入了哪些文件、命令输出、上下文注入或工具调用详情；不要展示原始思维链或内部推理。文件名、报错原文只在影响结论或需要用户决策时少量引用。
5. 遇到错误、重试、长时间等待或方案变化，马上用大白话说明发生了什么、对用户有什么影响、下一步怎么办；不确定要多久就直说。
6. 使用与用户一致的语言，把进度写在普通回复正文中，简短自然（通常每条 1–3 句），不要藏在思考或工具卡片里，也不要写成长篇报告。
7. 过程播报不等于最终答复：最终仍要单独给出结论、关键证据和必要的后续建议。

这是给用户看的工作说明，不是展示隐藏推理。即使任务复杂或耗时，也要让用户在等待期间心里有底。`;

export const inject = ['systemPrompt'];

/**
 * Register one static, non-interpolated system prompt section.
 * The registration is owned by this plugin's Cordis context and is removed
 * automatically when the plugin is disabled or unloaded.
 */
export function apply(ctx) {
  ctx.systemPrompt.section({
    name: PROGRESS_SECTION_NAME,
    order: PROGRESS_SECTION_ORDER,
    text: PROGRESS_RULE,
    interpolate: false,
  });
}
