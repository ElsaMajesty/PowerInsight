// 联调配置（唯一需要手改的地方）
//
// API_BASE_URL：后端 Node-RED 的地址。手机真机调试时填电脑的局域网 IPv4，
//   例如 'http://192.168.1.12:1880'；安卓模拟器用 'http://10.0.2.2:1880'；
//   iOS 模拟器可以直接用 'http://127.0.0.1:1880'。
// USE_MOCK：true 走本地 mock（无后端也能演示全部交互），联调时改 false。

export const API_BASE_URL = 'http://192.168.1.12:1880';

// 数据服务（server/app.py，读本地 SQLite）。默认端口 1881。
// 手机真机填电脑局域网 IPv4；安卓模拟器 http://10.0.2.2:1881；iOS 模拟器 127.0.0.1。
export const DATA_API_BASE_URL = 'http://192.168.1.12:1881';

export const USE_MOCK = true;

// 单次请求超时（毫秒）。局域网内后端响应通常在 5ms 以内，8 秒足够留出余量。
export const REQUEST_TIMEOUT = 8000;

// mock 模式下的模拟网络延迟（毫秒）
export const MOCK_LATENCY = 260;

// 快照日期只作为兜底：正常情况下 App 启动时会用 /api/health 返回的 snapshotDate 覆盖它。
export const FALLBACK_SNAPSHOT_DATE = '2026-12-02';