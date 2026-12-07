import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, writeFile, readdir, rm, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { diagnoseInstallLog, main, MAX_LOG_BYTES } from '../scripts/dsh-kline-doctor.mjs'

const broken = "[WARN] Broken lockfile: no entry for 'billion-context@0.1.219(@types/node@16.9.1)' in pnpm-lock.yaml"
const policy = '[ERR_PNPM_RESOLUTION_POLICY_VIOLATIONS_UNHANDLED] 1 resolution-policy violation was produced'

test('missing lock entries remain primary when a later policy error appears', () => {
  for (const log of [broken + '\n' + policy, policy + '\n' + broken,
    '✓ Lockfile passes supply-chain policies (verified 1m ago)\n' + broken + '\n' + policy]) {
    const report = diagnoseInstallLog(log)
    assert.equal(report.diagnosis, 'profile_lockfile_broken')
    assert.deepEqual(report.missing_packages, ['billion-context@0.1.219'])
    assert.deepEqual(report.secondary, ['resolution_policy_handler_error'])
    assert.equal(report.current_profile_verified, false)
    assert.equal(report.repair_performed, false)
  }
})

test('pnpm 12 wrapped errors and missing-entry codes do not require the old warning format', () => {
  for (const log of ['Error: ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY\n' + broken,
    '[ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY] missing snapshot']) {
    assert.equal(diagnoseInstallLog(log).diagnosis, 'profile_lockfile_broken')
  }
})

test('a policy handler error alone does not claim a broken lockfile or a specific waiting period', () => {
  const report = diagnoseInstallLog(policy)
  assert.equal(report.diagnosis, 'resolution_policy_handler_error')
  assert.deepEqual(report.missing_packages, [])
  assert.deepEqual(report.secondary, [])
})

test('successful or unsupported logs never claim a healthy current profile', () => {
  for (const log of ['', 'Done in 1s', 'Update failed: unknown reason', '✓ Lockfile passes supply-chain policies']) {
    const report = diagnoseInstallLog(log)
    assert.equal(report.diagnosis, 'unclassified')
    assert.equal(report.current_profile_verified, false)
  }
})

test('reports only bounded package identifiers, not private log lines, URLs, paths or peer suffixes', () => {
  const log = `${broken}\n${broken}\n${policy}\nhttps://registry.example/private?token=SECRET_TOKEN\nFTSHARE_API_KEY=SECRET_KEY\n/private/user-profile`
  const report = diagnoseInstallLog(log)
  assert.deepEqual(report.missing_packages, ['billion-context@0.1.219'])
  assert.doesNotMatch(JSON.stringify(report), /SECRET|registry\.example|user-profile|@types\/node/)
  const scoped = diagnoseInstallLog("Broken lockfile: no entry for '@scope/pkg@1.2.3-rc.1+build(peer@1.0.0)' in pnpm-lock.yaml")
  assert.deepEqual(scoped.missing_packages, ['@scope/pkg@1.2.3-rc.1+build'])
  const many = Array.from({length: 100}, (_, i) => `Broken lockfile: no entry for 'pkg-${i}@1.0.0'`).join('\n')
  assert.equal(diagnoseInstallLog(many).missing_packages.length, 20)
})

test('CLI reads Unicode/space paths without modifying the log, manifest, lockfile or security policy', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kline doctor 空格 '))
  try {
    const files = { 'pnpm.log': broken + '\n' + policy, 'package.json': '{"private":true}',
      'pnpm-lock.yaml': 'lockfileVersion: 9\n', 'pnpm-workspace.yaml': 'minimumReleaseAgeStrict: true\n' }
    for (const [name, value] of Object.entries(files)) await writeFile(join(dir, name), value)
    const output = [], errors = []
    assert.equal(await main(['--log', join(dir, 'pnpm.log'), '--json'], {out: s => output.push(s), error: s => errors.push(s)}), 1)
    assert.equal(JSON.parse(output[0]).diagnosis, 'profile_lockfile_broken')
    assert.deepEqual(errors, [])
    assert.deepEqual((await readdir(dir)).sort(), Object.keys(files).sort())
    for (const [name, value] of Object.entries(files)) assert.equal(await readFile(join(dir, name), 'utf8'), value)
    const cli = spawnSync(process.execPath, ['scripts/dsh-kline-doctor.mjs', '--log', join(dir, 'pnpm.log'), '--language', 'en'], {encoding:'utf8'})
    assert.equal(cli.status, 1)
    assert.match(cli.stdout, /missing dependency entries/)
    assert.match(cli.stdout, /does not modify profiles/)
  } finally { await rm(dir, {recursive:true, force:true}) }
})

test('invalid inputs and oversized logs fail without echoing potentially private arguments', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kline-doctor-input-'))
  try {
    const oversized = join(dir, 'large.log')
    await writeFile(oversized, Buffer.alloc(MAX_LOG_BYTES + 1))
    for (const args of [[], ['--token=PRIVATE'], ['--language','PRIVATE'], ['--language','__proto__'], ['--language','constructor'], ['--log',join(dir,'PRIVATE')],
      ['--log',dir], ['--log',oversized]]) {
      const output = [], errors = []
      assert.equal(await main(args, {out: s=>output.push(s), error:s=>errors.push(s)}), 2)
      assert.deepEqual(output, [])
      assert.doesNotMatch(errors.join('\n'), /PRIVATE/)
    }
    const output = []
    assert.equal(await main(['--help'], {out:s=>output.push(s)}), 0)
    assert.match(output.join('\n'), /不修改 profile/)
  } finally { await rm(dir,{recursive:true,force:true}) }
})

test('npm bin and directory aliases execute the CLI instead of silently exiting', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kline-doctor-bin-'))
  try {
    const source = fileURLToPath(new URL('..', import.meta.url))
    const alias = join(dir,'linked-package')
    await symlink(source,alias,'junction')
    const log = join(dir,'failure.log')
    await writeFile(log,broken)
    for (const flags of [[], ['--preserve-symlinks-main']]) {
      const result = spawnSync(process.execPath,[...flags,join(alias,'scripts/dsh-kline-doctor.mjs'),'--log',log,'--json'],{encoding:'utf8'})
      assert.equal(result.status,1,result.stderr)
      assert.equal(JSON.parse(result.stdout).diagnosis,'profile_lockfile_broken')
    }
  } finally { await rm(dir,{recursive:true,force:true}) }
})
