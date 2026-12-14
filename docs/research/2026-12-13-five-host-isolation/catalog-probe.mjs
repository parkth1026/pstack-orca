import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
const other = resolve('../parking-agents-manual')
const lab = mkdtempSync(join(tmpdir(), 'pstack-catalog-'))
const clean = join(lab, 'snapshot')
const expected = readdirSync('tree/skills')
const git = (...args) => execFileSync('git', ['-C', other, ...args], { encoding: 'utf8' }).trim()
const ref = git('rev-parse', 'HEAD')
const env = { ...process.env, HOME: lab, USERPROFILE: lab }
const data = {
  ref,
  files: git('status', '--short', '--', 'config/catalog.json', 'config/upstream-skills.json').split('\n'),
  results: [],
}
try {
  mkdirSync(clean)
  const archive = join(lab, 'snapshot.zip')
  git('archive', '--format=zip', '--output', archive, ref, 'scripts', 'config', 'skills', 'package.json')
  execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-Command',
      '[IO.Compression.ZipFile]::ExtractToDirectory($env:PROBE_ARCHIVE,$env:PROBE_DEST)',
    ],
    {
      env: { ...env, PROBE_ARCHIVE: archive, PROBE_DEST: clean },
      windowsHide: true,
    },
  )
  for (const dir of ['.agents', '.claude']) {
    for (const n of expected) {
      const folder = join(lab, dir, 'skills', n)
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'SKILL.md'), 'fixture')
    }
  }
  for (const [source, cwd] of [
    ['snapshot', clean],
    ['worktree', other],
  ]) {
    for (const target of ['agents', 'claude'])
      for (const set of ['default', 'all']) {
        const s = execFileSync(
          process.execPath,
          ['scripts/install-skills.mjs', '--target', target, '--set', set, '--dry-run'],
          { cwd, env, encoding: 'utf8', windowsHide: true },
        )
        const untouched =
          s
            .match(/Foreign entries left untouched [^:]+: ([^\n]+)/)?.[1]
            ?.trim()
            .split(', ') ?? []
        const converted = expected.filter((name) => s.includes(name + '  (real copy backed up'))
        const kept = expected.filter((name) => untouched.includes(name))
        data.results.push({
          source,
          target,
          set,
          untouched: kept.length,
          converted: converted.length,
          exceptions: kept.length < 5 ? kept : [],
        })
        if (kept.length + converted.length !== expected.length)
          throw Error('Unexpected preview. Inspect catalog output before drawing conclusions.')
      }
  }
  console.log(JSON.stringify(data, null, 2))
} finally {
  rmSync(lab, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
}
