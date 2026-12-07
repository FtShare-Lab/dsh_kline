# Plugin installation and update troubleshooting

[中文](installation-troubleshooting.md)

## Identify the failing layer

The market invokes the host installer, which manages dependencies shared by several plugins in a profile. A K-Line update can therefore fail because another plugin has an incomplete lockfile entry. `ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY` or `Broken lockfile: no entry for ...` identifies missing dependency records. A later `ERR_PNPM_RESOLUTION_POLICY_VIOLATIONS_UNHANDLED` must not mask that failure; the policy error alone does not prove that waiting 24 hours will help.

A K-Line release cannot directly repair the host profile. Avoid repeated uninstalls, deleting the profile, or globally disabling supply-chain checks.

## Analyze one failed installation log offline

With Node.js 22.19+, select the exported log for the failed operation, or `.plugin-manager/logs/<operation>/pnpm.log` inside its actual profile. This command downloads the diagnostic in an independent npm execution environment rather than adding it to the broken profile:

```sh
npx --yes --package @ftshare-lab/dsh-kline@0.6.18 dsh-kline-doctor --log "/path/to/pnpm.log" --language en
```

Alternatively, run `node scripts/dsh-kline-doctor.mjs --log "/path/to/pnpm.log" --language en` inside an extracted package. Add `--json` for structured output. The tool reads only that file. It does not upload logs, echo raw lines, credentials or paths, invoke installers, or modify profiles or policies. The input limit is 2 MiB; export a single operation log for larger files.

Exit codes: `1` identifies a supported installation error, `0` means unclassified, and `2` means invalid input. An unclassified result does not certify installation success. A historical log cannot verify the current profile state.

## Recover missing lockfile records

1. Identify the affected profile directory and the host's pnpm version. Do not run profile repair in the K-Line source checkout or assume that global pnpm matches the bundled version.
2. Stop concurrent installer writes. Back up `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` if present. Keep other plugin declarations, settings and data.
3. In that profile, use the host-matched pnpm to attempt the following repair. Scripts are ignored for this recovery step; retry the regular host update and startup afterward.

```sh
pnpm install --no-frozen-lockfile --lockfile-only --fix-lockfile --ignore-scripts
```

4. Review the diff: missing package/snapshot records should be restored and plugin versions should still match their declarations. Investigate unrelated upgrades or policy changes. Some pnpm versions automatically add `minimumReleaseAgeExclude` entries; do not blindly accept them or disable global policy to force success.
5. Verify the dependency graph and retry the update in the market. A successful exit with missing records is not a successful repair.

```sh
pnpm install --frozen-lockfile --ignore-scripts
```

If this still fails on the actual host version, test a targeted rebuild on a backup: remove only the confirmed broken dependency entry from the lockfile's importer, retain its version declaration in `package.json`, then regenerate and review the lockfile. This is a manual recovery option, not an automatic tool action or an instruction to remove the plugin or arbitrary lines.

## Tested scope

On 2026-12-07, isolated tests used DSH Desktop 0.2.2-rc.3's Node 24.21.0/pnpm 11.28.5 and official npm pnpm 12.26.0. Both the fix-lockfile approach and targeted importer rebuild restored a missing `billion-context@0.1.219(@types/node@16.9.1)` entry, passed a subsequent frozen install, and allowed K-Line 0.6.14 → 0.6.16 to update while retaining the billion-context and Node types versions.

On 11.28.5, `--lockfile-only` alone could exit successfully while leaving the broken entry. Do not equate its exit code with repair, or claim that fix-lockfile fails on every 12.x release. The trailing policy error in the original feedback was not fully reproduced. Existing user profiles were unchanged; the original desktop market update-button flow was not verified.

References: [pnpm install options](https://pnpm.io/cli/install), [the market maintainer's related lockfile/policy report](https://github.com/dsh-market/dsh-market/issues/1075).
