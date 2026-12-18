import path from 'node:path'
import { readDir, readJson, readText, statSafe } from '../kit/fsx.js'
import { parse as parseSemver } from '../kit/semver.js'

const REQUIRED_FILES = ['lib', 'cordis.patch.yml', 'locale', 'README.md', 'LICENSE']

function finding(code, ok, field, detail, fix = null) {
  return { code, ok, field, detail, fix }
}

async function exists(target) {
  return Boolean(await statSafe(target))
}

/** Is the plugin's declared dsh range syntactically usable? */
export function rangeLooksValid(range) {
  const text = String(range ?? '').trim()
  if (!text) return false
  return /^(\^|~|>=|>|<=|<|=)?\s*v?\d+/.test(text) || text === '*' || text.startsWith('>=')
}

/** Validate one plugin directory against the L5 publish contract. */
export async function checkPackage(dir) {
  const findings = []
  const manifestPath = path.join(dir, 'package.json')
  const manifest = await readJson(manifestPath, null)
  if (!manifest) {
    findings.push(finding('L001', false, 'package.json', 'missing or unparsable', 'add a valid package.json'))
    return { dir, name: path.basename(dir), findings, manifest: null, ok: false, blocking: findings.length }
  }
  const name = manifest.name ?? path.basename(dir)
  findings.push(finding('L001', true, 'package.json', 'parses'))

  const nameOk = Boolean(manifest.name) && /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(manifest.name)
  findings.push(finding('L002', nameOk, 'name', manifest.name ?? 'missing', 'use lowercase, no spaces; scoped names need @scope/'))
  const versionOk = Boolean(parseSemver(manifest.version))
  findings.push(finding('L003', versionOk, 'version', manifest.version ?? 'missing', 'set a semver version such as 0.1.0'))

  const descriptionOk = typeof manifest.description === 'string' && manifest.description.trim().length >= 40
  findings.push(finding('L004', descriptionOk, 'description', `${(manifest.description ?? '').length} chars`, 'write 1-2 sentences naming the problem it solves; this is the npm search snippet'))

  const keywords = Array.isArray(manifest.keywords) ? manifest.keywords : []
  const keywordsOk = keywords.includes('dsh') && keywords.includes('dsh-plugin') && keywords.length >= 6
  findings.push(finding('L005', keywordsOk, 'keywords', `${keywords.length}: ${keywords.slice(0, 8).join(', ')}`, 'include "dsh", "dsh-plugin" and 4+ search terms users would type'))

  const licenseOk = Boolean(manifest.license)
  findings.push(finding('L006', licenseOk, 'license', manifest.license ?? 'missing', 'declare a license; MIT is fine for these plugins'))

  const patch = manifest.dsh?.bundle?.patch
  const patchFile = patch ? path.join(dir, patch.replace(/^\.\//, '')) : null
  const patchOk = Boolean(patch) && Boolean(patchFile) && (await exists(patchFile))
  findings.push(finding('L007', patchOk, 'dsh.bundle.patch', patch ?? 'missing', 'add "dsh": { "bundle": { "patch": "./cordis.patch.yml" } } and ship the file'))

  const main = manifest.main ?? manifest.exports?.['.']
  const mainPath = typeof main === 'string' ? path.join(dir, String(main).replace(/^\.\//, '')) : null
  const mainOk = Boolean(mainPath) && (await exists(mainPath))
  findings.push(finding('L008', mainOk, 'main', String(main ?? 'missing'), 'build lib/ before packing so the entry exists'))

  const files = Array.isArray(manifest.files) ? manifest.files : []
  const missingFiles = REQUIRED_FILES.filter((required) => !files.some((entry) => entry === required || entry.startsWith(`${required}/`)))
  findings.push(finding('L009', files.length > 0 && missingFiles.length === 0, 'files', files.length ? `missing: ${missingFiles.join(', ') || 'none'}` : 'no allow-list', 'declare files so lib, the patch, locale and README ship'))

  const dshRange = manifest.engines?.dsh
  findings.push(finding('L010', rangeLooksValid(dshRange), 'engines.dsh', dshRange ?? 'missing', 'pin the range you actually tested, e.g. ">=0.2.2-rc.5 <0.3.0"'))

  const nodeRange = manifest.engines?.node
  findings.push(finding('L011', Boolean(nodeRange), 'engines.node', nodeRange ?? 'missing', 'declare engines.node, e.g. ">=20"'))

  const localeDir = path.join(dir, 'locale')
  const localeFiles = (await readDir(localeDir)).filter((entry) => entry.isFile() && entry.name.endsWith('.json')).map((entry) => entry.name)
  const enLocale = await readJson(path.join(localeDir, 'en.json'), null)
  const zhLocale = await readJson(path.join(localeDir, 'zh.json'), null)
  const localeOk = localeFiles.includes('en.json') && localeFiles.includes('zh.json') && Boolean(enLocale?.meta?.title) && Boolean(zhLocale?.meta?.title)
  findings.push(finding('L012', localeOk, 'locale', localeFiles.join(', ') || 'missing', 'ship locale/en.json and locale/zh.json with meta.title and meta.description'))

  const readme = await readText(path.join(dir, 'README.md'))
  const readmeZh = await readText(path.join(dir, 'README.zh.md'))
  const installLine = readme ? /dsh plugin --profile \w+ add \S+/.test(readme) : false
  const sections = readme ? (readme.match(/^## /gm) ?? []).length : 0
  findings.push(finding('L013', Boolean(readme) && installLine && sections >= 3, 'README.md', readme ? `${sections} sections, install command ${installLine ? 'present' : 'missing'}` : 'missing', 'add an install command and at least three ## sections'))
  findings.push(finding('L014', Boolean(readmeZh), 'README.zh.md', readmeZh ? 'present' : 'missing', 'ship a Chinese README; the registry shows it next to the English one'))

  const provenance = manifest.publishConfig?.provenance === true
  findings.push(finding('L015', provenance, 'publishConfig.provenance', provenance ? 'true' : 'missing', 'set "publishConfig": { "provenance": true } so the registry attests the build'))

  const repoOk = Boolean(manifest.repository?.url)
  const bugsOk = Boolean(manifest.bugs?.url)
  findings.push(finding('L016', repoOk && bugsOk, 'repository/bugs', `${manifest.repository?.url ?? 'missing'} / ${manifest.bugs?.url ?? 'missing'}`, 'point repository and bugs at the real repo so provenance resolves'))

  const libEntries = (await readDir(path.join(dir, 'lib'))).filter((entry) => entry.isFile())
  findings.push(finding('L017', libEntries.length > 0, 'lib/', libEntries.length ? `${libEntries.length} file(s)` : 'empty or missing', 'run npm run build'))

  const secret = await scanForSecrets(path.join(dir, 'lib'))
  findings.push(
    finding(
      'L018',
      secret.length === 0,
      'lib/',
      secret.length ? secret.map((entry) => `${entry.file} (${entry.type})`).slice(0, 3).join('; ') : 'no credential-shaped strings',
      'remove or load at runtime instead of shipping',
    ),
  )

  const blocking = findings.filter((item) => !item.ok && ['L001', 'L002', 'L003', 'L007', 'L008', 'L010', 'L013', 'L017'].includes(item.code)).length
  return { dir, name, findings, manifest, ok: findings.every((item) => item.ok), blocking }
}

const SECRET_PATTERNS = [
  { type: 'API key (sk-)', re: /sk-[a-z0-9]{16,}/gi },
  { type: 'npm token', re: /npm_[a-z0-9]{20,}/gi },
  { type: 'GitHub token', re: /ghp_[a-z0-9]{20,}/gi },
  { type: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/gi },
]

/**
 * Credential-shaped strings inside shipped code. Reports only the file and
 * the credential family; the matched value itself is never echoed.
 */
export async function scanForSecrets(dir) {
  const hits = []
  const entries = await readDir(dir)
  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (!/\.(js|mjs|cjs|json|yml|yaml)$/i.test(entry.name)) continue
    const text = (await readText(path.join(dir, entry.name))) ?? ''
    for (const pattern of SECRET_PATTERNS) {
      pattern.re.lastIndex = 0
      if (pattern.re.test(text)) {
        hits.push({ file: entry.name, type: pattern.type })
        break
      }
    }
  }
  return hits
}

/** What the registry listing block should say, generated from the manifest. */
export async function readmeBlock(dir, options = {}) {
  const manifest = await readJson(path.join(dir, 'package.json'), null)
  if (!manifest) throw new Error(`no package.json in ${dir}`)
  const profile = options.profile ?? 'web'
  const tools = options.tools ?? []
  const lines = []
  lines.push('## Install')
  lines.push('')
  lines.push('```bash')
  lines.push(`dsh plugin --profile ${profile} add ${manifest.name}`)
  lines.push('```')
  lines.push('')
  lines.push('## Compatibility')
  lines.push('')
  lines.push(`- dsh: \`${manifest.engines?.dsh ?? 'unspecified'}\``)
  lines.push(`- node: \`${manifest.engines?.node ?? 'unspecified'}\``)
  lines.push(`- license: ${manifest.license ?? 'unspecified'}`)
  if (tools.length) {
    lines.push('')
    lines.push('## Tools')
    lines.push('')
    lines.push(`- ${tools.join('\n- ')}`)
  }
  return lines.join('\n')
}
