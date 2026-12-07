# flows

`powerinsight-flows.json` 是可直接导入的 Node-RED 流程（含六个接口 + 初始化节点）。

## 导入方式

Node-RED 界面右上菜单 → Import → 粘贴/选择本文件 → Deploy。

## 修改流程

1. 先在 Node-RED 界面里改，改完 Deploy 验证
2. 菜单 → Export → Current flow → 下载 JSON
3. 用下载的 JSON **覆盖本文件**，commit 一次
4. 群里通知：flows 已更新，CPD 无需改代码（字段未变）

## 重要说明

- 本文件里的电价 / 预测 / 供需数据为**内置生成器**（不调 Python），保证演示不依赖外部文件。
  接真实数据时，把对应 function 节点替换为 `file in` 读 `analytics` 导出的 JSON，字段保持不变。
- 设备状态存在 **flow context**，需在 `settings.js` 配 `contextStorage: localfilesystem` 才能重启后不丢。
