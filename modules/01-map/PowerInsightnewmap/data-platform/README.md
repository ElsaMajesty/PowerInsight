# data-platform

数据侧的公共能力：从平台取数、补数、质检。四个业务模块都依赖这里，但不属于任何一个成员的个人目录。

```
data-platform/
├── crawler/     平台接口采集（现货、供需、机组、预测、用电）
├── synth/       96 点曲线形态库（补数、训练集、mock 共用）
└── quality/     数据自洽审计
```

## 环境

```bash
cd data-platform
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # 填 Authorization 与 clientid
```

凭证从浏览器开发者工具的任意一个业务请求里复制，`Authorization` 带 `Bearer ` 前缀，`clientid` 是固定的一串 MD5。token 有效期通常几小时，失效会直接抛 `PermissionError`，重新抓一次即可。

## 采集

```bash
python -m crawler.spot     --start 2026-11-01 --end 2026-11-30 --out ../datasets_四类/02_实时电价/01_现货出清
python -m crawler.supply   --start 2026-11-01 --end 2026-11-30 --out ../datasets_四类/03_供需/01_供需平衡
python -m crawler.unit     --start 2026-11-01 --end 2026-11-30 --out ../datasets_四类/01_地图
python -m crawler.forecast --start 2026-11-01 --end 2026-11-30 --out ../datasets_四类/04_预测/01_电价预测
python -m crawler.usage    --start 2026-11-01 --end 2026-11-30 --out ../datasets_四类/03_供需/05_用电负荷/02_实际用电
```

每个脚本都是：按天切任务、线程池并发、已存在文件跳过（断点续跑）、失败与无数据分别写 `fail.log` / `nodata.log`。默认并发 4，平台对高频请求会限流，不要调到 10 以上。

## 补数

平台只提供部分历史与未来 4 天窗口。`synth/shapes.py` 提供 96 点形态（系统负荷、风光出力、分行业用电）与竞价空间到电价的映射，缺口日期按形态 + 季节因子 + 噪声补出来，口径与平台一致（24/96 点、单位 MW 与 元/MWh）。

## 质检

```bash
python -m quality.audit --root "../datasets_四类" --sample 200
```

检查五项：结构（点数、时间轴）、闭合（竞价空间 = 负荷 − 风 − 光 − 水 − 非市场化火电）、越界（电价、负荷）、口径（光伏夜间出力、加权均价）、时间（文件名与 meta 日期）。输出按问题类型分组。

## 与主链路的关系

```
data-platform（取数与补数）
      │
      ▼
modules/01-04（按板块聚合、算指标、导出 API JSON）
      │
      ▼
ctcp/flows（Node-RED 读导出文件或内置生成器 → HTTP 接口）
      │
      ▼
cpd（App 展示与下发控制）
```
