import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8')
const readJson = relative => JSON.parse(read(relative))

function walk(relative) {
  const absolute = path.join(root, relative)
  if (!fs.existsSync(absolute)) return []
  if (fs.statSync(absolute).isFile()) return [relative.replaceAll('\\', '/')]
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap(entry => {
    const child = path.join(relative, entry.name)
    return entry.isDirectory() ? walk(child) : [child.replaceAll('\\', '/')]
  })
}

const pluginRoots = ['plugins/dsh-codex-progress', 'plugins/dsh-loaded-skills']

test('each plugin is a self-contained, installable DSH bundle', () => {
  for (const relative of pluginRoots) {
    const dir = path.join(root, relative)
    const manifest = readJson(`${relative}/package.json`)
    assert.equal(manifest.type, 'module', relative)
    assert.equal(manifest.license, 'MIT', relative)
    assert.equal(manifest.repository?.directory, relative.replaceAll('\\', '/'))
    assert.match(manifest.repository?.url ?? '', /Icms99\/dsh-local-extensions/)
    assert.equal(manifest.dependencies, undefined, `${relative}: keep the bundle dependency-free`)
    assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml', relative)
    assert.equal(manifest.exports?.['.'], './index.js', relative)
    assert.equal(manifest.exports?.['./icon'], './icon.svg', relative)
    assert.equal(fs.existsSync(path.join(dir, 'README.md')), true, relative)
    assert.equal(fs.existsSync(path.join(dir, 'LICENSE')), true, relative)

    const patch = read(`${relative}/cordis.patch.yml`)
    assert.match(patch, /^\s*-?\s*insert:/m, relative)
    for (const entry of manifest.files ?? []) {
      const hasRuntimeFile = entry.includes('*')
        ? walk(relative).some(file => new RegExp('^' + entry
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replaceAll('*', '[^/]+') + '$').test(file.slice(relative.length + 1)))
        : fs.existsSync(path.join(dir, entry))
      assert.equal(hasRuntimeFile, true, `${relative}: declared file missing: ${entry}`)
    }
  }
})

test('the loaded-skills client still targets DSH web UI and looks up real skill records', () => {
  const manifest = readJson('plugins/dsh-loaded-skills/package.json')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session-panel'))
  const client = read('plugins/dsh-loaded-skills/client.js')
  assert.match(client, /loadedSkillHistory/)
  assert.match(client, /refreshProjections/)
})

test('hand-written skill has valid front matter and all referenced files', () => {
  const text = read('skills/resumable-work/SKILL.md')
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  assert.ok(match, 'SKILL.md must start with YAML front matter')
  const front = match[1]
  assert.match(front, /^name:\s*resumable-work\s*$/m)
  assert.match(front, /^description:\s*\S.+$/m)
  assert.match(front, /^whenToUse:\s*\S.+$/m)
  assert.match(text, /references\/progress-log-template\.md/)
  const template = read('skills/resumable-work/references/progress-log-template.md')
  assert.match(template, /任务契约/)
  assert.match(template, /阶段 0 · 工具关/)
})

test('test fixture is synthetic and carries no real session identifiers', () => {
  const fixture = readJson('plugins/dsh-loaded-skills/tests/fixtures/session-synthetic.json')
  assert.equal(fixture.sourceSession, 'synthetic-loaded-skills-demo')
  assert.match(fixture.note, /synthetic/i)
  const names = fixture.events.map(event => event?.data?.source?.name).filter(Boolean)
  assert.ok(names.every(name => ['alpha', 'beta', 'gamma', 'delta'].includes(name)))
  assert.equal(fixture.events.length, 14)
})

test('published sources and docs contain no personal workspace paths or session IDs', () => {
  const files = [
    'README.md',
    ...walk('plugins').filter(file => !/(^|\/)tests?\//.test(file)),
    ...walk('skills'),
  ].filter(file => /\.(js|mjs|json|md|ya?ml|svg|txt)$/.test(file))
  const forbidden = [
    ['personal workspace name', /VIBECODING|qrdeng/i],
    ['real session identifier', /session-2ff46919/i],
    ['absolute Windows drive path', /(^|[^A-Za-z])[A-Za-z]:\\/],
    ['private key block', /BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY/],
    ['GitHub token', /gh[pousr]_[A-Za-z0-9_]{20,}/],
  ]
  for (const file of files) {
    const text = read(file)
    for (const [label, pattern] of forbidden) {
      assert.doesNotMatch(text, pattern, `${file}: ${label}`)
    }
  }
})

test('curated tree excludes local work, releases, dependencies and tarballs', () => {
  const files = walk('.')
  for (const file of files) {
    assert.doesNotMatch(file, /(^|\/)(?:node_modules|work|release)(\/|$)/, file)
    assert.doesNotMatch(file, /\.(?:tgz|log)$/i, file)
  }
  assert.ok(!files.includes('plugins/dsh-loaded-skills/PROGRESS.md'))
  assert.ok(!files.includes('plugins/dsh-loaded-skills/tests/fixtures/session-2ff46919.json'))
})
