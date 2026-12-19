import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import test from 'node:test';

import {
  apply,
  inject,
  PROGRESS_RULE,
  PROGRESS_SECTION_NAME,
  PROGRESS_SECTION_ORDER,
} from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

test('registers one static system prompt section', () => {
  const sections = [];
  const ctx = {
    systemPrompt: {
      section(section) {
        sections.push(section);
        return () => {};
      },
    },
  };
  apply(ctx);
  assert.equal(sections.length, 1);
  const [section] = sections;
  assert.equal(section.name, PROGRESS_SECTION_NAME);
  assert.equal(section.order, PROGRESS_SECTION_ORDER);
  assert.equal(section.text, PROGRESS_RULE);
  assert.equal(section.interpolate, false);
  assert.deepEqual(inject, ['systemPrompt']);
});

test('rule asks for concise commentary and forbids raw-log dumping', () => {
  assert.match(PROGRESS_RULE, /调用工具前/);
  assert.match(PROGRESS_RULE, /每批工具返回后/);
  assert.match(PROGRESS_RULE, /下一步/);
  assert.match(PROGRESS_RULE, /不要逐条罗列/);
  assert.match(PROGRESS_RULE, /不要展示原始思维链/);
  assert.match(PROGRESS_RULE, /1–3 句/);
});

test('manifest is a self-contained, host-only bundle', () => {
  assert.equal(manifest.name, 'dsh-codex-progress');
  assert.equal(manifest.version, '1.0.4');
  assert.equal(manifest.private, true);
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(manifest.dsh.client, undefined);
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.engines.dsh, '^0.3.0-rc.1');
  assert.equal(manifest.repository.directory, 'plugins/dsh-codex-progress');
  assert.equal(manifest.exports['.'], './index.js');
  assert.equal(manifest.exports['./icon'], './icon.svg');
  const patch = readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /id: dsh-codex-progress/);
  assert.match(patch, /name: dsh-codex-progress/);
});

test('declared runtime and display files exist', () => {
  for (const rel of [
    'index.js',
    'cordis.patch.yml',
    'locale/zh.json',
    'locale/en.json',
    'icon.svg',
    'README.md',
    'README.zh.md',
    'LICENSE',
  ]) {
    assert.equal(existsSync(path.join(root, rel)), true, rel);
  }
  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(readFileSync(path.join(root, `locale/${locale}.json`), 'utf8')).meta;
    assert.equal(typeof meta.title, 'string');
    assert.equal(meta.title.length > 0, true);
    assert.equal(typeof meta.description, 'string');
    assert.equal(meta.description.length > 0, true);
  }
  const zhMeta = JSON.parse(readFileSync(path.join(root, 'locale/zh.json'), 'utf8')).meta;
  assert.match(zhMeta.description, /简洁/);
  const zhReadme = readFileSync(path.join(root, 'README.zh.md'), 'utf8');
  assert.match(zhReadme, /设为「简洁」/);
  assert.match(zhReadme, /不改变 DSH 现有的思考预览展示/);
  assert.match(zhReadme, /plugin_manager/);
  assert.match(zhReadme, /dsh-local-extensions/);
  assert.equal(/[A-Za-z]:\\/.test(zhReadme), false);
  assert.equal(/VIBECODING|default-workspace|Junction/.test(zhReadme), false);
  const icon = readFileSync(path.join(root, 'icon.svg'), 'utf8');
  assert.match(icon, /<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/);
  assert.equal(/<script|<style|<text|<image|foreignObject|onload=/i.test(icon), false);
});
