# Which notification survived? / 保留了哪次通知？

[English quickstart](../../README.md#try-it) · [中文快速上手](../../README.zh-CN.md#试跑样例)

Each user should get the first notification for each order exactly once. Alice retries order 7. Bob also has order 7, and Alice has order 8. Those last two notifications must survive unchanged.

每个用户的每笔订单只保留首次通知。Alice 重试订单 7。Bob 也有订单 7，Alice 还有订单 8。后两条通知都要保留原样。

## Compare · 对照三种实现

From this directory on `main`, run the example with Node.js 22+. The comparison runs entirely in memory. It needs no Orca installation, network or model calls.

在 `main` 分支的这个目录中，用 Node.js 22 或更高版本运行以下命令。对照过程在内存中完成。无需安装 Orca、联网或调用模型。

```sh
node repro.mjs --compare
```

| Function / 实现 | Alice, order 7 / Alice 的订单 7 | Total / 总数 | Check / 判定 |
| --- | --- | --- | --- |
| [`current`](./notify.mjs) · 原始实现 | `[1,2]` | 4 | FAIL |
| [`overwrite`](./solutions.mjs#L1-L4) · 覆盖旧通知 | `[2]` | 3 | FAIL |
| [`keepFirst`](./solutions.mjs#L6-L9) · 保留首次通知 | `[1]` | 3 | PASS |

A total of three is insufficient. `[2]` means that the retry replaced the first message. `others=true` means that the other two orders still have their original notifications.

只核对总数会漏掉错误。`[2]` 表示重试覆盖了首次通知。`others=true` 表示另外两笔订单都保留了首次通知。

## Fix · 自己动手修复

1. Run the check below on the original [notify.mjs](./notify.mjs). Expect `FAIL` and exit code `1`.
2. Edit only `notify.mjs`. Run the same check again. Expect `PASS` and exit code `0`. The comparison's `current` row follows your edits.

1. 用下面的命令检查原始 [notify.mjs](./notify.mjs)。预期输出 `FAIL`，退出码为 `1`。
2. 只改 `notify.mjs`，再次运行同一命令。修复后应输出 `PASS`，退出码为 `0`。对照结果中的 `current` 行也会随之改变。

```sh
node repro.mjs
```

<details>
<summary>Why do the results differ? / 为什么结果不同？</summary>

The original key includes the attempt number. A retry creates a new entry. Both alternatives use only the user and event IDs. `overwrite` replaces the value every time. `keepFirst` writes only if the key is missing.

原始实现把尝试次数也放进了键，重试就会新增一条记录。两种修复都只用用户 ID 和事件 ID 作为键。`overwrite` 每次都会写入。`keepFirst` 只在键不存在时写入。

</details>
