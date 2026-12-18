import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply, name, inject } from '../src/index.js'
import { checkPackage, rangeLooksValid, scanForSecrets } from '../src/core/checks.js'

function mockCtx() {
  const commands = new Map()
  const tools = new Map()
  return {
    commands,
    tools,
    log() {},
    commandsApi: {
      register(definition) {
        commands.set(definition.name, definition)
        return () => commands.delete(definition.name)
      },
    },
    toolsApi: {
      register(definition) {
        tools.set(definition.name, definition)
        return () => tools.delete(definition.name)
      },
    },
  }
}

async function makePlugin(root, overrides = {}, options = {}) {
  const dir = path.join(root, overrides.name?.split('/').pop() ?? 'demo-plugin')
  await mkdir(path.join(dir, 'lib'), { recursive: true })
  await mkdir(path.join(dir, 'locale'), { recursive: true })
  const manifest = {
    name: 'demo-plugin',
    version: '0.1.0',
    description: 'A demo plugin that explains, in one sentence, exactly what it does for a DSH user.',
    keywords: ['dsh', 'dsh-plugin', 'demo', 'example', 'test', 'fixture'],
    license: 'MIT',
    type: 'module',
    main: './lib/index.js',
    files: ['lib', 'cordis.patch.yml', 'locale', 'README.md', 'LICENSE'],
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    engines: { dsh: '>=0.2.2-rc.5 <0.3.0', node: '>=20' },
    publishConfig: { access: 'public', provenance: true },
    repository: { url: 'git+https://github.com/liuhange789/demo-plugin.git' },
    bugs: { url: 'https://github.com/liuhange789/demo-plugin/issues' },
    ...overrides,
  }
  await writeFile(path.join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
  await writeFile(path.join(dir, 'lib', 'index.js'), options.lib ?? 'export function apply() {}\n')
  await writeFile(path.join(dir, 'cordis.patch.yml'), '- insert:\n    - id: demo-plugin\n      name: "demo-plugin"\n')
  await writeFile(path.join(dir, 'locale', 'en.json'), JSON.stringify({ meta: { title: 'Demo', description: 'demo' } }))
  await writeFile(path.join(dir, 'locale', 'zh.json'), JSON.stringify({ meta: { title: '演示', description: '演示' } }))
  await writeFile(path.join(dir, 'README.md'), '# demo\n\n## Install\n\n```bash\ndsh plugin --profile web add demo-plugin\n```\n\n## Tools\n\n- demo\n\n## Compatibility\n\n- dsh 0.2.2\n')
  await writeFile(path.join(dir, 'README.zh.md'), '# 演示\n')
  return dir
}

test('plugin exposes the DSH contract', () => {
  assert.equal(name, 'dsh-l5')
  assert.deepEqual([...inject], ['tools', 'commands'])
})

test('a conforming package passes every check', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-l5-good-'))
  try {
    const dir = await makePlugin(root)
    const result = await checkPackage(dir)
    const failed = result.findings.filter((item) => !item.ok)
    assert.deepEqual(failed.map((item) => `${item.code}:${item.detail}`), [])
    assert.equal(result.ok, true)
    assert.equal(result.blocking, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('each broken field is named with its own code and fix', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-l5-bad-'))
  try {
    const dir = await makePlugin(
      root,
      {
        name: 'Bad Name',
        version: 'not-a-version',
        description: 'short',
        keywords: ['dsh'],
        dsh: {},
        engines: {},
        publishConfig: {},
        files: ['lib'],
      },
      { lib: 'export const key = "sk-abcdefghijklmnopqrst"\n' },
    )
    const result = await checkPackage(dir)
    const failed = new Set(result.findings.filter((item) => !item.ok).map((item) => item.code))
    for (const code of ['L002', 'L003', 'L004', 'L005', 'L007', 'L009', 'L010', 'L011', 'L015', 'L018']) {
      assert.ok(failed.has(code), `expected ${code} to fail`)
    }
    assert.ok(result.blocking >= 4)
    for (const item of result.findings.filter((entry) => !entry.ok)) assert.ok(item.fix, `${item.code} needs a fix hint`)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a plugin with no package.json is refused instead of guessed', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-l5-empty-'))
  try {
    const result = await checkPackage(root)
    assert.equal(result.findings[0].code, 'L001')
    assert.equal(result.ok, false)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('range and secret helpers behave on the edge cases', async () => {
  assert.equal(rangeLooksValid('>=0.2.2-rc.5 <0.3.0'), true)
  assert.equal(rangeLooksValid('^0.2.0'), true)
  assert.equal(rangeLooksValid(''), false)
  assert.equal(rangeLooksValid('latest'), false)
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-l5-secret-'))
  try {
    const dir = path.join(root, 'p')
    await mkdir(path.join(dir, 'lib'), { recursive: true })
    await writeFile(path.join(dir, 'lib', 'a.js'), 'const token = "ghp_abcdefghijklmnopqrstuvwx"\n')
    const hits = await scanForSecrets(path.join(dir, 'lib'))
    assert.equal(hits.length, 1)
    assert.equal(hits[0].file, 'a.js')
    assert.match(hits[0].type, /API key|token|private key/)
    assert.ok(!JSON.stringify(hits[0]).includes('sk-abcdefghijklmnopqrst'), 'the matched secret value must not be echoed')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('tools and commands answer through the host adapters', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-l5-host-'))
  try {
    const dir = await makePlugin(root)
    const state = mockCtx()
    const ctx = { ...state, commands: state.commandsApi, tools: state.toolsApi, authorizedPaths: [root] }
    const dispose = apply(ctx, { locale: 'en' })

    const checked = await state.tools.get('l5_check').execute({ dir }, {})
    assert.match(checked, /checks passed/)
    assert.match(checked, /Everything the L5 contract asks for is present/)

    const plan = await state.tools.get('l5_fix_plan').execute({ dir }, {})
    assert.match(plan, /Nothing to fix/)

    const block = await state.tools.get('l5_readme_block').execute({ dir, tools: ['l5_check'] }, {})
    assert.match(block, /dsh plugin --profile web add demo-plugin/)
    assert.match(block, />=0\.2\.2-rc\.5/)

    const command = await state.commands.get('l5').handler({ rawInput: dir })
    assert.equal(command.kind, 'success')
    assert.match(command.text, /L001/)

    const ghost = await state.commands.get('l5').handler({ rawInput: path.join(root, 'nowhere') })
    assert.equal(ghost.kind, 'error')
    assert.match(ghost.text, /no package\.json/)

    dispose()
    assert.equal(state.tools.size, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
