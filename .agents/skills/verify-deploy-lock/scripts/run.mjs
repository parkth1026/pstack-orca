#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REPO_ROOT = resolve(SKILL_DIR, '..', '..', '..')
const TOOL = {
  version: '1.7.1',
  url: 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.1/tla2tools.jar',
  sha256: 'd532ba31aafe17afba1130f92410d9257454ff7393d1eb2fe032f0c07f352da5',
}

const args = process.argv.slice(2)
let config = 'InstallLock.cfg'
let spec = join(SKILL_DIR, 'InstallLock.tla')
let explicitConfig = false
let explicitSpec = false
for (let index = 0; index < args.length; index += 1) {
  const flag = args[index]
  if (flag === '--fresh') config = 'InstallLockFresh.cfg'
  else if (flag === '--config') {
    config = args[(index += 1)] ?? ''
    explicitConfig = true
  } else if (flag === '--spec') {
    spec = args[(index += 1)] ?? ''
    explicitSpec = true
  } else {
    console.error(`Unknown option: ${flag}\nUsage: node ${fileURLToPath(import.meta.url)} [--fresh] [--config <file>] [--spec <file>]`)
    process.exit(2)
  }
  if (!config || !spec) process.exit(2)
}
const findFile = (file, explicit) => {
  if (!explicit) return resolve(SKILL_DIR, file)
  const fromCwd = resolve(process.cwd(), file)
  return existsSync(fromCwd) ? fromCwd : resolve(SKILL_DIR, file)
}
config = findFile(config, explicitConfig)
spec = findFile(spec, explicitSpec)

const jar = process.env.TLA2TOOLS_JAR || join(REPO_ROOT, '.audit', 'tools', `tla2tools-v${TOOL.version}.jar`)

async function ensureJar() {
  if (existsSync(jar)) {
    const sha = createHash('sha256').update(readFileSync(jar)).digest('hex')
    if (sha === TOOL.sha256) return
    throw new Error(`TLA+ tools jar checksum mismatch at ${jar}: ${sha}`)
  }
  if (process.env.TLA2TOOLS_JAR) throw new Error(`TLA2TOOLS_JAR does not exist: ${jar}`)
  mkdirSync(dirname(jar), { recursive: true })
  const response = await fetch(TOOL.url)
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${TOOL.url}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const sha = createHash('sha256').update(bytes).digest('hex')
  if (sha !== TOOL.sha256) throw new Error(`Downloaded TLA+ tools checksum mismatch: ${sha}`)
  writeFileSync(jar, bytes)
  console.log(`Downloaded tla2tools v${TOOL.version} to ${jar}`)
}

try {
  await ensureJar()
  const workdir = mkdtempSync(join(tmpdir(), 'tlc-install-lock-'))
  try {
    const stagedSpec = join(workdir, 'InstallLock.tla')
    const stagedConfig = join(workdir, 'model.cfg')
    copyFileSync(spec, stagedSpec)
    copyFileSync(config, stagedConfig)
    const result = spawnSync(
      'java',
      ['-cp', jar, 'tlc2.TLC', '-config', 'model.cfg', '-metadir', join(workdir, 'states'), 'InstallLock.tla'],
      { cwd: workdir, stdio: 'inherit', windowsHide: true },
    )
    if (result.error) throw new Error(`Could not run java: ${result.error.message}`)
    process.exitCode = result.status ?? 1
  } finally {
    rmSync(workdir, { recursive: true, force: true })
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
