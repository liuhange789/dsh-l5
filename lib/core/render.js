import { bullets, code, table, truncate } from '../kit/md.js'

/** Pass/fail table: what passed, what failed, and the exact fix per failure. */
export function renderCheck(result, t) {
  const failed = result.findings.filter((item) => !item.ok)
  const lines = [t('headline', { name: result.name, passed: result.findings.length - failed.length, total: result.findings.length })]
  if (result.blocking) lines.push(t('blocking', { count: result.blocking }))
  lines.push('')
  lines.push(
    table(
      [t('col.code'), t('col.check'), t('col.result'), t('col.detail')],
      result.findings.map((item) => [item.code, item.field, item.ok ? t('pass') : t('fail'), truncate(item.detail, 90)]),
    ),
  )
  if (failed.length) {
    lines.push('', t('fixes'))
    lines.push(bullets(failed.map((item) => `${code(item.code)} ${item.field}: ${item.fix ?? '—'}`)))
  } else {
    lines.push('', t('ready'))
  }
  lines.push('', t('hint'))
  return lines.join('\n')
}

/** Dry-run fix plan: ordered, with the file each fix touches. */
export function renderFixPlan(result, t) {
  const failed = result.findings.filter((item) => !item.ok)
  if (!failed.length) return t('nothingToFix')
  const lines = [t('planHead', { count: failed.length }), '']
  lines.push(
    table(
      [t('col.code'), t('col.field'), t('col.fix')],
      failed.map((item) => [item.code, item.field, item.fix ?? '—']),
    ),
  )
  lines.push('', t('planNote'))
  return lines.join('\n')
}

/** The block that goes into the README, printed verbatim. */
export function renderBlock(block, t) {
  return [t('blockHead'), '', '```md', block, '```', '', t('blockNote')].join('\n')
}
