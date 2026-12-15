# Which notification survived? / 保留了哪次通知？

[English quickstart](../../README.md#try-it) · [中文快速上手](../../README.zh-CN.md#试跑样例)

Keep the first notification per user and event. Alice retries order 7. Bob also has order 7, and Alice has order 8. A retry must leave both of those messages alone.

同一用户、同一事件只保留第一次通知。Alice 重试订单 7。Bob 也有订单 7，Alice 还有订单 8。这两条通知都要保留。

From the repository root, run the following command with Node.js 22 or later. The sample deliberately starts with a failure. It uses no network, dependencies or model calls.

在仓库根目录用 Node.js 22 或更新版本运行以下命令。样例故意保留了缺陷，第一次运行应失败。无需联网、安装依赖或调用模型。

```sh
node examples/notification-retry/repro.mjs
```

| Change / 改动 | Alice, order 7 / Alice 的订单 7 | Total / 总数 | Exit / 退出码 |
| --- | --- | --- | --- |
| Original / 原始实现 | `[1,2]` | 4 | 1 |
| Overwrite / 覆盖旧通知 | `[2]` | 3 | 1 |
| Keep first / 保留首次通知 | `[1]` | 3 | 0 |

Edit only [notify.mjs](./notify.mjs) in a test checkout. Rerun the same command. [The check](./repro.mjs) also requires the other two notifications to retain their original attempts.

在测试副本中只改 [notify.mjs](./notify.mjs)。再次运行相同命令。[测试](./repro.mjs)还会核对另外两条通知是否都保留了第一次尝试。

<details>
<summary>Compare the two fixes / 对照两种修复</summary>

**Overwrite / 覆盖旧通知** — Three messages survive, but the retry replaces the original. 数量正确，重试却覆盖了首次通知。

```js
export function sendOnce(inbox, userId, eventId, attempt) {
  const key = JSON.stringify([userId, eventId])
  inbox.set(key, { userId, eventId, attempt })
}
```

**Keep first / 保留首次通知** — Remove the attempt number from the key and keep the existence check. 从键中移除尝试次数，保留写入前的检查。

```js
export function sendOnce(inbox, userId, eventId, attempt) {
  const key = JSON.stringify([userId, eventId])
  if (!inbox.has(key)) inbox.set(key, { userId, eventId, attempt })
}
```

</details>
