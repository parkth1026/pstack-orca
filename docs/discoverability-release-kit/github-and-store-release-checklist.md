# Release parkth1026/pstack-orca and update Parking's GitHub profile

This is a local release kit. Wait for the owner's final approval of the frozen commit, both READMEs, the [benchmark](../benchmark-track1-v2.md), the [profile](README-profile.md) and the [avatar](avatar-p.png) before publishing or editing any account.

## 1. Publish the approved release

- [ ] Integrate the reviewed change into `pstack-orca-dev`. Follow the [release checklist](../release-checklist.md) for the version bump, changelog, Bun checks and isolated install. Keep the plugin ID `parkth1026-pstack-orca`, the local access disclosures and the upstream [notice](../../NOTICE.md).
- [ ] Check the v0.7.1 in-place upgrade and per-host removal. Verify shared ownership, modified files and configuration before uninstall. Check for leftover managed files.
- [ ] Run the full test suite, offline guide browser check, release verification and `node scripts/verify-store-readiness.mjs --strict-orca --json` in a clean checkout. Keep the kit outside `images/`. Record the clean release SHA and matching inspect and release content hashes.
- [ ] Confirm the owner approved that exact release SHA. Fast-forward `main` to it, publish the branch and create a fresh matching version tag and GitHub Release. Stop on a failed check, a diverged branch or an existing tag.
- [ ] Check the public README, both benchmark links and the release tag before changing the description or profile.

## 2. Update GitHub

- [ ] Keep the repository name `parkth1026/pstack-orca`. Set **Description** to the following text.

> Lauren Tan (@poteto)'s pstack as an Orca plugin for Claude Code, Codex & Antigravity, with an autopilot workflow and cross-agent blind review. Includes a single-run A/B benchmark of the unbundled pstack-supervisor contract (7/7) vs a native single-agent baseline (6/7).

- [ ] Set **Topics** to the complete list below.

```text
orca orca-plugin pstack poteto claude-code codex antigravity agent-skills skills claude-skills codex-skills antigravity-skills agent-plugin multi-agent code-review benchmark
```

- [ ] Enable **Discussions**. Provide **Q&A** and **Benchmarks** categories.
- [ ] Set the display name to **Parking**. Upload [avatar-p.png](avatar-p.png) and check the circular crop at 48 px. Keep [avatar-p.svg](avatar-p.svg) as the source. Use the project URL for the website and leave private details blank.
- [ ] Set **Bio** to the following text.

> Building multi-agent developer tools, verifiable coding-agent workflows & local-first infrastructure. Creator of parkth1026/pstack-orca.

- [ ] Create the public profile repository `parkth1026/parkth1026`. Publish [README-profile.md](README-profile.md) as its root `README.md`.
- [ ] Pin `pstack-orca`, `ssh-easy-link` and `wayfinder-graph` in that order. Check the profile and links while signed out.
- [ ] Compare the public values with the copy above. Verify the release tag, enabled Discussions, topics, custom avatar and public profile repository.

```sh
gh repo view 'parkth1026/pstack-orca' --json description,repositoryTopics,hasDiscussionsEnabled,latestRelease
gh api 'users/parkth1026' --jq '{login,name,bio,avatar_url,public_repos}'
gh repo view 'parkth1026/parkth1026' --json nameWithOwner,visibility
```

## 3. Submit to the Orca community catalog

- [ ] Use the [Orca community submission process](https://github.com/stablyai/orca-community-plugins) for the approved repository and tag. **Do not apply to or submit to `stablyai/orca-plugins`.**
- [ ] Check that the listing credits @poteto, names Claude Code, Codex and Antigravity, and links to the README with the blind review benchmark.
- [ ] Review the 512×512 poteto avatar at full size and 48 px. Check the 1600×1000 cover for the goal, optional review and agent choices. Check the dark English screenshots in [listing order](../release-checklist.md) from Quick Start through Setup.
- [ ] Check for digits in the description, cover text, frame headers, alt text and captions. Remove any you find. Compare each screenshot's alt text in `orca plugin release-entry . --json` with the identical manifest caption (120 characters maximum).
- [ ] Record the submission date and link. Check `status.json` for `state`, `ref`, `update.ref` and `update.reasons` per the [release checklist](../release-checklist.md#check-the-remote-listing). Treat a pending update separately from a listed release.
- [ ] When listed, search [Orca plugins](https://orca.dev/plugins) for `pstack`. Confirm the version, images, zero extra grants and **Open in Orca** installation in a fresh profile.

## 4. Recheck discovery 1–2 weeks after release and submission

Run each fixed query on GitHub, the web and a web-enabled AI assistant. Use `gh search repos 'pstack orca'` on GitHub, substituting each query verbatim. Record the date, search engine or model, locale, result depth and evidence URLs. Mark misses explicitly. A blank cell means unmeasured.

| Fixed query | 2026-12-29 baseline | GitHub rank and URL | Web rank and URL | AI citation and attribution |
| --- | --- | --- | --- | --- |
| `parkth1026/pstack-orca` | Web and AI missed | | | |
| `pstack orca benchmark` | GitHub, web and AI missed | | | |
| `pstack orca blind review` | GitHub missed | | | |
| `pstack orca` | GitHub #4, 4 stars, incomplete description | | | |
| `best practice pstack in orca` | Web and AI missed | | | |

Compare GitHub rank, description, topics, stars and forks with available baseline data. Web and AI searches recorded zero hits for this repository before release. Check whether each result identifies the correct owner and cites Track 1 V2 accurately, including the `pstack-supervisor` and native baseline arms, BG6 and the extra review cost. Record wrong attributions separately. Recheck `pstack` in the community catalog against the original unlisted state and record the install result.
