# Progress commentary (dsh-codex-progress)

[中文说明](README.zh.md)

Lets the model in every session narrate its work like Codex: state the plan and reason before acting, then briefly report key progress, risks, and next steps after each batch of tool calls.

Source: [Icms99/dsh-local-extensions · plugins/dsh-codex-progress](https://github.com/Icms99/dsh-local-extensions/tree/main/plugins/dsh-codex-progress).

## What it does

- Registers one static, non-interpolated system prompt section named `progress-broadcast` through DSH's official `systemPrompt.section()` API.
- The rule asks the model to speak before every tool call, report key results after each batch before continuing, update at least once per major phase of a long task, explain errors/retries/plan changes in plain language, and focus on what matters instead of listing file reads/writes, command output, injected context, or raw chain-of-thought.
- It guides how the model writes to the user. It is not hard enforcement, adds no reasoning, and the model may occasionally forget; saying “进度” (progress) is enough to nudge it.
- It adds one fixed rule to the system prompt of each new request, using a small number of input tokens, and that rule text is recorded in the session log.

## What it does not do

- No UI changes: it does not auto-expand reasoning or tool cards, and merely installing it does not hide the built-in process rows. **For the least visual noise, set Settings → General → Work step display to Compact**: it hides the first-line reasoning preview and keeps tool/reasoning bodies collapsed by default, while still leaving single-line category summary headers. Standard still shows live process-header details and the first line of settled reasoning, so it is not the quiet choice. This plugin adds the “thinking out loud” progress text; it does not redesign DSH's layout.
- No business-file reads, network access, conversation storage, tool additions, extra model calls, or runtime dependencies.
- The rule does not ask the model to output raw chain-of-thought and does not change DSH's existing thinking preview display. “Process commentary” here means user-facing progress notes.

## Install

This directory is a self-contained DSH Host bundle.

1. Clone `https://github.com/Icms99/dsh-local-extensions.git`.
2. Open **Plugins → Add plugin** in DSH and choose `plugins/dsh-codex-progress` from the clone.
3. Alternatively, in a session with `plugin_manager`, call `install_bundle` with the absolute path to this directory.
4. Reload or restart DSH if the host asks for it.

After installation, the **Plugins** page shows **进度播报 / Progress commentary** with an original icon: a blue speech bubble with three short lines and an orange live dot.

Compatibility: `engines.dsh = ^0.3.0-rc.1`; the installed local build is enabled on DSH 0.3.0-rc.3. Re-verify before moving to 0.4.

## Toggle and uninstall

- Turn it off on the **Plugins** page to stop adding the rule to subsequent requests; the next prompt assembly retires the section and the plugin stays installed, so it can be re-enabled. If you quit before another request is made after disabling, the committed old section may remain in that session's history until you reopen/send again or re-enable it.
- Uninstall it from the **Plugins** page when no longer needed.
- The rule is delivered as a system prompt section committed to the session log, so the text itself is stored in affected sessions' logs. Disabling the plugin retires the section for later requests.

## Test

Run from this directory:

```powershell
node --test
```

The tests verify the section name/order, disabled interpolation, key rule phrases, manifest fields, display resources, and that the docs stay portable.

## Maintenance

- The commentary rule is `PROGRESS_RULE` in `index.js`.
- The plugin-page title and description are in `locale/zh.json` and `locale/en.json`; the icon is `icon.svg`.
- When changing the version or manifest contract, update `package.json`, the matching assertions in `test/smoke.test.mjs`, and both READMEs before running the tests.

## License

MIT. The icon is original artwork for this plugin.
