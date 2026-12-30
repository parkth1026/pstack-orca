# Release to the Orca community catalog

Use this checklist only for an approved release. The next example is `0.8.0`. Substitute the new version everywhere on later releases. Stop at the first failure.

## Prepare a clean candidate

1. On `pstack-orca-dev`, bump `orca-plugin.json` to `0.8.0`. Keep `id` as `parkth1026-pstack-orca`, omit `publisher` and retain `execution: trusted-worker` and `capabilities: []`.
2. Update the versions in both reference documents and the plugin UI verification recipe. Move the release notes under `## [0.8.0]` in `CHANGELOG.md` and keep an Unreleased heading.
3. Review the icon at 48 px, the 16:10 cover and the four dark English screenshots. Compare both READMEs with the panel in a live Orca window. The browser checks do not cover the real sidebar, the system clipboard or the guide tab. Check the automatic sync and local access disclosures. In an isolated profile, use **pstack setup** > **Setup** > **Remove** for each host. Check shared and modified files, `config.json` and `install-state.json` before running `orca plugin uninstall parkth1026.parkth1026-pstack-orca`. Verify a [v0.7.1 in-place upgrade](../README.md#upgrade-from-v071). The three watch-pr tests keep their installed `.test.ts` names. After removing all hosts with unmodified files, neither skills directory should contain watch-pr `.test.ts` or `.spec.ts` files.
4. Commit the candidate. Use a fresh checkout with no scratch files. Install the [verification prerequisites](../CONTRIBUTING.md#verify-a-change). Run the Bun check in a separate copy of this commit so dependencies stay outside the release tree.

```sh
cd tree/skills/poteto-mode/scripts
bun install --frozen-lockfile
bun run typecheck
bun test watch-pr
```

5. Confirm all three suites ran with zero failures. In the clean release tree run the following checks. On Windows use pwsh with `$env:PATH = 'C:\Windows\System32;' + $env:PATH`.

```sh
git status --porcelain
node scripts/verify.mjs --release 0.8.0
node scripts/verify-store-readiness.mjs --strict-orca --json
git rev-parse HEAD
```

Require empty status, five successful Orca checks, a release commit equal to HEAD and identical inspect and release content hashes. Record the verified SHA.

## Publish the approved commit

Confirm that the development branch still points to the verified SHA. Stop if the tag exists or a fast-forward fails. Never move a published tag.

```sh
git switch main
git merge --ff-only pstack-orca-dev
git rev-parse HEAD
```

After checking HEAD against the recorded SHA, publish the branch and matching tag.

```sh
git push origin main
git tag -a v0.8.0 -m 'v0.8.0'
git push origin v0.8.0
```

Confirm the listing matches the product. The pstack setup panel syncs 64 Markdown skill entries, companion scripts and 2 native roles to Claude Code, Codex and Antigravity. Check the offline English and Chinese guide. Use the [release kit](discoverability-release-kit/github-and-store-release-checklist.md#2-update-github) for the GitHub description, topics, profile and community submission.

Review the [store images](../CONTRIBUTING.md#regenerate-the-store-images) at 1600×1000 and as thumbnails on a dark background. The cover should explain starting with a goal, optional independent review and agent choices. Check that the description, cover text, frame headers, alt text and captions contain no digits. Match the committed screenshot order and alt text to `orca plugin release-entry . --json`. Each caption must equal its alt text and fit in 120 characters.

Check all screenshots in dark mode and English. Look for hidden or clipped text, Chinese characters, language switches, version labels and dated model names.

1. In Quick Start, search for “fix a bug”. **Fix a bug** stays selected. Read the full prompt about duplicate notifications after a retry and find **Copy**.
2. In the prompt workbench, **Verify one change** shows the filled retry example, cross-vendor blind review, the local branch, “Do not push or merge.” and **Copy**.
3. Follow each route from the prompt to verification in the guide diagram.
4. Setup shows **Install detected CLIs**. Role Overrides shows Claude with Codex as backup, then Codex and Antigravity as judge choices. Each seat uses **Use Orca settings**.

## Check the remote listing

Find `parkth1026/pstack-orca` in the community [status.json](https://github.com/stablyai/orca-community-plugins/blob/main/status.json). Check `state`, `ref`, `update.ref` and `update.reasons`.

- `state: listed` with `ref: v0.8.0` means the catalog lists this release. Check the [public listing](https://www.onorca.dev/plugins/parkth1026/pstack-orca) for the version, images and grants. Test [Open in Orca](https://orca.dev/plugins/parkth1026.parkth1026-pstack-orca?catalog=community) in a fresh profile.
- If `ref` is older and `update.ref` is `v0.8.0`, the old release is still live. For `under-review` in `update.reasons`, wait for server review and check again. Local success cannot bypass review.
- For rejection, inspect `reasons` and `update.reasons` for `identity-hold`, `binary-files` or `validation`. Resolve the reported issue before preparing another version.
