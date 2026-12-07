# PowerInsight｜陕西电力现货互联产品（CPD+CTCP）完整开发总纲
> 仓库：GitHub PowerInsight，main分支受保护；原始数据不上Git，只上传代码、脚本、文档、flows、PPT等
> 硬件方案：**Simulated hardware（软件模拟设备，无实物开发板）**，设备状态保存在Node‑RED上下文变量，符合课程方案A

## 一、目前已经就绪 / 已经完成的内容
✅ 数据源：spiritfox.cn 陕西电力现货平台，爬虫脚本、清洗、ML/神经网络预测代码完成
✅ 数据输出：标准化快照JSON（15min步长，每日96个时间点），符合契约字段规范
✅ 仓库目录结构搭建、.gitignore配置（屏蔽所有数据文件夹、密钥、缓存）
✅ 文档骨架：分工、接口契约、环境说明、联调清单
✅ M1产品idea、4个核心Tab页面需求确定（地图节点 / 现货电价 / 供需机组 / 电价预测）
✅ 链路模型：App ↔ HTTP GET/POST ↔ Node‑RED ↔ 模拟硬件状态

## 二、还没有开发、必须完成的内容（核心清单）
1. **Data Contract 数据契约定稿**
2. Node‑RED 4.1.15 流程：全部HTTP接口、状态持久化、读取快照、指令处理、导出flows.json
3. React Native App 底座：路由、底部Tab导航、全局请求封装、加载/报错组件、样式统一
4. 4个业务Tab页面开发（地图、电价、供需、预测）
5. 设备控制页面（课程强制POST下发指令，实现双向通信闭环）
6. Mock JSON文件（和契约完全一致，给前端M2阶段开发调试）
7. 全链路联调：App切换到真实接口，同局域网测试读写闭环
8. 交付材料：汇报PPT（覆盖课程强制8大板块）、A3/A4系统框图Poster
9. 答辩准备：所有人熟悉全链路、接口、代码、数据流

> ⚠️ 重点：**如果缺【设备控制+POST接口】，直接扣分（单向通信）**

## 三、开发目标
1. 满足M3提交三样强制交付：React Native App源码、PPT、Poster；附带flows.json加分
2. 现场演示闭环：
   用户App点击控制按钮 → App POST指令 → Node‑RED更新设备内部状态 → App GET刷新状态，界面更新
3. 所有JSON结构严格对齐Data Contract，CPD、CTCP、mock数据三方一字不差
4. 通信只用HTTP GET/POST，Node‑RED版本固定4.1.15，局域网访问 `电脑IPv4:1880`
5. Expo Go 直接运行，**不使用原生编译、不付费、不依赖云端服务**
6. 答辩：任意组员都可以解释整条链路、任意接口、任意模块代码

## 四、工具清单
### 统一基础工具
- Git + GitHub（代码协作）
- Node‑RED：**固定版本 4.1.15（npx node-red@4.1.15）**
- VS Code（所有人统一编辑器）
### CPD（React Native App）
- Expo Go（手机真机预览，安卓优先，iOS兼容，不需要Android Studio/Xcode付费账号）
- 依赖包（仅这些，不新增）
  - `@react-navigation/native`、`@react-navigation/bottom-tabs`（导航）
  - `react-native-chart-kit`（图表）
  - `react-native-svg`
  - `expo`、`expo-status-bar`
- 语言：JavaScript（不使用TypeScript）
### 数据侧
- Python（仅用于爬虫、清洗、预测、导出快照JSON，Python脚本不参与App/Node‑RED运行链路）
- Conda（管理Python环境）
### 文档&产出
- Markdown（仓库文档）
- PowerPoint / Figma（可选，做Poster框图，手绘框图也可以）

## 五、6人分工｜每人任务、交付物、分支、职责边界
> 人员代号：A / B / C / D / E / F
### A｜数据 + CTCP后端（爬虫、预测、Node‑RED接口开发）
分支：`feature/crawler-node-red`
1. 任务
    - 定稿 `docs/01-Data-Contract.md`，输出标准JSON样例
    - 运行爬虫&预测脚本，输出标准快照JSON，放到共享盘
    - 搭建Node‑RED 4.1.15，按契约实现全部GET/POST接口
    - 维护Node‑RED全局设备状态变量，接收POST指令、修改状态
    - 浏览器curl逐个自测接口，保证返回结构和契约一致
    - 最终导出 `flows.json`，提交仓库
2. 交付物：契约文档、快照导出脚本、flows.json、接口自测记录
3. 依赖：契约定稿后，B、CDEF前端才能开发

### B｜App全局底座 + 设备控制页（CPD全局）
分支：`feature/cpd-base`
1. 任务
    - 搭建Expo RN项目，配置底部4Tab导航、状态栏、全局配色
    - 封装 `src/api/client.js`：BASE_URL、USE_MOCK开关、请求拦截、错误捕获
    - 封装全局复用组件：加载弹窗、报错提示、卡片组件
    - **设备控制页面**：控制按钮、状态展示、下发指令
    - 提供统一mock数据导入路径，给4页面开发同学使用
    - 维护App依赖版本，写cpd/README启动说明
2. 交付物：可运行RN底座、全局请求工具、设备页代码、mock目录

### C｜页面1：电网节点地图页
分支：`feature/page-map`
- 在B的底座上开发页面，读取 `/api/map/nodes` GET接口
- 展示电网节点信息、负荷数据、时间筛选
- 只读取数据，不写POST；页面图表、布局、交互
- 交付：页面源码、页面截图（用于PPT）

### D｜页面2：现货电价页
分支：`feature/page-price`
- 读取 `/api/price/series` GET接口
- 分时电价曲线、峰谷标注、时间切换
- 交付：页面源码、页面截图

### E｜页面3：供需机组页
分支：`feature/supply-demand`
- 读取 `/api/supply/overview` GET接口
- 机组出力、供需平衡、竞价空间展示
- 交付：页面源码、页面截图

### F｜页面4：电价预测页
分支：`feature/page-forecast`
- 读取 `/api/price/forecast` GET接口
- 预测曲线、置信区间、历史对比
- 交付：预测页面源码

> 协作规则：
> 1. 所有人只在自己feature分支开发，写完提交PR，审核后合并cpd分支，禁止直接push main
> 2. 任何需要新增全局组件，统一提需求给B，页面开发者不修改client.js、导航、全局样式
> 3. A修改契约，必须通知全员同步更新mock、接口、页面解析逻辑

## 六、规定接口清单（Data Contract 正式版，固定，不许私自改动）
> 基础地址：`http://[电脑IPv4]:1880`
> 全部返回Content-Type: application/json
> ✅ GET：读取数据；✅ POST：下发控制指令（课程要求双向通信）

| Method | Path | 用途 | 调用方 |
| ---- | ---- | ---- | ---- |
| GET | `/api/health` | 健康检测，判断后端是否连通 | App全局 |
| GET | `/api/device/status` | 读取模拟硬件当前设备状态 | 设备页 |
| GET | `/api/device/log` | 设备操作日志 | 设备页 |
| POST | `/api/device/command` | 下发控制指令（唯一写接口） | 设备页 |
| GET | `/api/map/nodes` | 电网节点、负荷数据 | 地图页（C） |
| GET | `/api/price/series` | 历史现货电价时序 | 电价页（D） |
| GET | `/api/supply/overview` | 机组出力、供需平衡 | 供需页（E） |
| GET | `/api/price/forecast` | 电价预测结果 | 预测页（F） |

### POST `/api/device/command` 规范
请求体（JSON）
```json
{
  "command": "setMode",
  "value": "auto"
}
```
可选command：`setPower` / `setMode` / `setThresholds` / `chargeInLowPrice`
返回：更新后的完整device状态（和GET `/api/device/status` 返回结构一致）

### GET `/api/device/status` 返回样例
```json
{
  "success": true,
  "device": {
    "powerEnabled": true,
    "mode": "auto",
    "threshold": 350,
    "lowPriceCharge": false
  }
}
```

## 七、两周开发计划（时间线，严格对齐课程节点）
> 起点：11.30，DDL M3：12.13
### 阶段1：11.30–12.03（W6，内部节点：CTCP接口完成）
1. A：定稿Data Contract，完成Node‑RED全部flows，浏览器curl全部接口自测通过，导出flows.json
2. B：完成RN底座、导航、请求封装、设备页、mock数据全部就位
3. C/D/E/F：基于mock数据，完成各自页面静态页面、图表、交互
4. 本阶段目标：所有页面mock模式跑通；后端接口浏览器单独调通，**暂不联调**

### 阶段2：12.04–12.10（W7，核心：全链路联调）
1. B切换 `USE_MOCK=false`，配置局域网IP
2. 全员一起联调：App真实请求Node‑RED接口
3. 重点测试POST控制链路：下发指令 → 状态更新 → GET刷新
4. 排查：字段不匹配、网络不通、跨域、Node‑RED未Deploy等问题
5. F同步制作PPT、Poster，收集所有页面截图、Node‑RED截图、接口文档

### 阶段3：12.11–12.13（收尾、打包、提交准备）
1. 全组完整跑一遍演示流程，模拟现场答辩
2. 代码整理、注释补全、仓库清理、版本锁定
3. 打包交付物：App源码 + PPT + Poster + flows.json，准备LMS上传
4. 全员通读全部代码、接口文档、数据流，准备老师随机提问

### 阶段4：12.14 / 12.17 现场汇报演示
上台演示完整闭环，每个人准备回答任意模块问题

## 八、硬性规定
1. **Data Contract是唯一真值**，任何字段修改必须全员同步更新文档并进行说明、mock、Node‑RED、前端解析代码，禁止单方面私自改
2. Node‑RED版本锁定4.1.15
3. 通信只允许HTTP GET/POST，禁止MQTT、WebSocket等其他协议
4. 用户端只能是React Native App，Node‑RED面板仅调试，不能作为产品界面
5. 原始数据集、快照JSON不上传GitHub，只上传生成数据的脚本
6. 不引入任何付费云端服务、第三方地图SDK、后端云托管
7. 分支规范：main保护，feature分支开发，PR合并，禁止随意提交main
8. 必须保留POST控制链路，不能只做数据展示单向读取

## 九、仓库内对应文件位置（固定路径）
```
docs/
├─ 01-Data-Contract.md          # 接口、JSON样例（核心契约）
├─ 00-团队分工.md               # 人员分工、排期
├─ 08-数据格式与接口速查.md
├─ 09-技术选型与本地环境.md
cpd/
├─ src/api/client.js            # 请求封装、MOCK开关、BASE_URL
├─ src/api/endpoints.js         # 接口函数统一管理
├─ src/mock/                    # 静态mock json（和契约对齐）
├─ src/screens/
│   ├─ DevicePage.js            # B：设备控制页（POST）
│   ├─ MapPage.js               # C
│   ├─ PricePage.js             # D
│   ├─ SupplyPage.js            # E
│   └─ ForecastPage.js          # F
ctcp/
└─ flows/powerinsight-flows.json # Node‑RED导出流
data-platform/                  # A的爬虫、预测、导出脚本
slides/                         # PPT
poster/                         # Poster框图
```

