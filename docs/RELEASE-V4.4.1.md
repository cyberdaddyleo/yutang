# v4.4.1 · 画鱼缸常亮（源码更新）

2026-12-01：画鱼缸固定为白天，不再随时间入夜；四季、天气、其他五个主题和已有存档保持原样。源码版本与设置面板版本统一为 4.4.1。

本次按用户要求仅更新 GitHub 源码，没有重新打包桌面应用或新增二进制 Release。现有 [v4.4 桌面包](https://github.com/cyberdaddyleo/yutang/releases/tag/v4.4) 仍是 4.4.0，画鱼缸仍保留日夜变化。

## 本次验证

- `pnpm install --frozen-lockfile` 通过。
- `node --test tests/*.test.js`：682/682 通过，无失败、跳过或取消；其中画鱼缸环境测试明确断言传入夜晚仍返回白天。
- `node --test electron/policy.test.cjs`：5/5 通过。
- `pnpm build` 通过；保留已有的 JavaScript 分包体积提示。
- 本次未重新运行桌面应用或修改系统时间进行视觉验证，也未重新制作桌面包；不将自动测试当作实机验收。
