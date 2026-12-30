# Hi, I'm Parking (@parkth1026)

I build local-first developer tools and workflows for checking the changes coding agents make.

## Featured work

### [parkth1026/pstack-orca](https://github.com/parkth1026/pstack-orca)

My community port of Lauren Tan (@poteto)'s pstack brings Claude Code, Codex and Antigravity into Orca. With `pstack-autopilot`, one model writes the change and another vendor's model reviews it independently.

[Track 1 Eval V2](https://github.com/parkth1026/pstack-orca/blob/main/docs/benchmark-track1-v2.md) is a single run on three tasks. It compared the unbundled `pstack-supervisor` contract, with Codex authors and Claude blind reviewers, against a native single-agent Antigravity baseline. Both passed 57/57 acceptance checks. Blind review caught a refund against the wrong order revision before delivery. The contract arm passed 7/7 defect probes against 6/7 for the baseline, with 16 vs 3 workers and about 60 vs 18 minutes. The arms used different author models. The run did not test `pstack-autopilot`.

### [parkth1026/ssh-easy-link](https://github.com/parkth1026/ssh-easy-link)

Pair and manage passwordless OpenSSH connections for coding agents on Windows, macOS and Linux.

### [parkth1026/wayfinder-graph](https://github.com/parkth1026/wayfinder-graph)

Read GitHub and GitLab issues locally and explore their dependencies on a graph.

## Engineering focus

I use cross-vendor checks and benchmarks to find gaps in acceptance tests. I design automation to stop when a required check fails.
