import path from 'node:path'
import { createI18n } from './kit/i18n.js'
import { statSafe } from './kit/fsx.js'
import { createLogger, registerCommand, registerTool } from './kit/host.js'
import { checkPackage, readmeBlock } from './core/checks.js'
import { renderBlock, renderCheck, renderFixPlan } from './core/render.js'
import { en, zh } from './i18n.js'

export const name = 'dsh-l5'
export const inject = ['tools', 'commands']

const DEFAULT_CONFIG = {
  locale: 'auto',
  profile: 'web',
}

export function apply(ctx, config = {}) {
  const settings = { ...DEFAULT_CONFIG, ...config }
  const t = createI18n({ en, zh }, { locale: settings.locale }).t
  const log = createLogger(ctx, name)
  const disposers = []

  const target = async (dir) => {
    const resolved = path.resolve(String(dir ?? '.').trim() || '.')
    const info = await statSafe(resolved)
    if (!info?.isDirectory()) throw new Error(t('notFound', { path: resolved }))
    return resolved
  }

  const check = async (dir) => {
    const result = await checkPackage(await target(dir))
    log.info(`l5 ${result.name}: ${result.findings.filter((item) => !item.ok).length} failures`)
    return result
  }

  disposers.push(
    registerCommand(ctx, {
      name: 'l5',
      description: 'Run the L5 publish contract over a plugin directory: manifest, bundle patch, engines, locale, README, built entry.',
      input: '[dir]',
      handler: async (raw) => renderCheck(await check(raw || '.'), t),
    }),
  )

  disposers.push(
    registerCommand(ctx, {
      name: 'l5-fix',
      description: 'Show the ordered fix list for a plugin directory. Read-only.',
      input: '[dir]',
      handler: async (raw) => renderFixPlan(await check(raw || '.'), t),
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'l5_check',
      description:
        'Run the L5 publish contract over a DSH plugin directory before publishing: package name and version validity, description and keywords that make it searchable, dsh.bundle.patch shipped, engines.dsh range, built lib entry, files allow-list, locale files, README install command, provenance flag, repository/bugs fields and credential-shaped strings in the shipped code. Every failure carries the exact field and the fix. Use when the user is about to publish a plugin or asks why a plugin will not mount.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dir: { type: 'string', description: 'Plugin directory, defaults to the current workspace' },
        },
      },
      async execute(args) {
        return renderCheck(await check(args.dir), t)
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'l5_fix_plan',
      description:
        'Turn the L5 check failures into an ordered fix plan with the field and the concrete change per row. Read-only: it never edits the package. Use after l5_check when the user asks what to change first.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dir: { type: 'string', description: 'Plugin directory' },
        },
      },
      async execute(args) {
        return renderFixPlan(await check(args.dir), t)
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'l5_readme_block',
      description:
        'Generate the README block registries expect — install command, compatibility table and tool list — straight from package.json so the README can never drift from the manifest. Returns Markdown, ready to paste.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dir: { type: 'string', description: 'Plugin directory' },
          tools: { type: 'array', items: { type: 'string' }, description: 'Tool names to list, e.g. ["l5_check"]' },
        },
      },
      async execute(args) {
        const dir = await target(args.dir)
        const block = await readmeBlock(dir, { profile: settings.profile, tools: args.tools ?? [] })
        return renderBlock(block, t)
      },
    }),
  )

  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.()
      } catch {
        // Disposal is best effort.
      }
    }
  }
}
