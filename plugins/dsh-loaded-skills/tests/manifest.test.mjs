import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const readJson = relative => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'))
const manifest = readJson('package.json')

test('manifest declares the verified DSH engine, host bundle, client entry, and display resources', () => {
  assert.equal(manifest.name, '@local/dsh-loaded-skills')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.scripts.test, 'node --test')
  assert.equal(manifest.repository.directory, 'plugins/dsh-loaded-skills')
  assert.equal(manifest.engines.dsh, '^0.3.0-rc.3')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.dsh.client.immediately, true)
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.equal(manifest.exports['./icon'], './icon.svg')
})

test('all declared runtime files exist and metadata is localized', () => {
  for (const relative of ['index.js', 'client.js', 'lib/fold.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.ok(fs.statSync(path.join(root, relative)).isFile(), relative)
  }
  const zh = readJson('locale/zh.json')
  const en = readJson('locale/en.json')
  assert.equal(zh.meta.title, '已加载 skill')
  assert.match(zh.meta.description, /skill 工具结果/)
  assert.match(en.meta.description, /full session log/)
  assert.equal(zh.meta.detail, undefined)
  assert.equal(en.meta.detail, undefined)
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /<svg[^>]+viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|foreignObject|onclick=/i)
  assert.ok(fs.statSync(path.join(root, 'icon.svg')).size < 256 * 1024)
})

test('JavaScript files parse cleanly in the installed Node runtime', () => {
  for (const relative of ['index.js', 'client.js', 'lib/fold.js']) {
    const checked = spawnSync(process.execPath, ['--check', path.join(root, relative)], { encoding: 'utf8' })
    assert.equal(checked.status, 0, `${relative}: ${checked.stderr}`)
  }
})

test('client seeds a missing projection baseline and avoids Harness Client imports', () => {
  const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  assert.match(client, /sessions\.refreshProjections\(sessionId\)/)
  assert.match(client, /conversation\.session\.panel\.section/)
  assert.match(client, /id:\s*'loaded-skills'/)
  assert.doesNotMatch(client, /from ['"]@deepseek-ai\/dsh-client-/)
  assert.doesNotMatch(client, /require\(['"]@deepseek-ai\/dsh-client-/)
})
