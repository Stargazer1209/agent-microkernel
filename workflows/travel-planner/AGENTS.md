# Map-First Travel Planner (旅行地理规划器)

## Project Overview
纯客户端、零构建本地优先国内自由行地图规划器。将多日行程建模为独立时空单元，提供有向拓扑路线、动态规划与门票预约规约。

## Architecture & Conventions
- **Zero-Build Stack**: 原生 HTML5 + ES Modules + Tailwind CDN + Leaflet.js 1.9.4 + Leaflet PolylineDecorator。严禁引入 Node.js/Webpack/Vite 打包构建链。
- **Tile Strategy**: 默认挂载免 Key 高德道路瓦片（`webrd0{s}.is.autonavi.com`），支持一键平滑切换至 OpenStreetMap。
- **Coordinate Engine**: `js/coord_transform.js`（Krasovsky 椭球体 GCJ-02 / WGS-84 双向互转引擎，误差 < 0.05mm）。
- **State & Storage**: `js/store.js` 纯客户端 `localStorage` 响应式存盘，支持标准 JSON 导出与空白会话一键导入还原。
- **BYOK Geocoding**: `js/byok.js` 高德 Web 服务 Key 客户端隔离存储，激活沿路步行导航与地理逆编码。
- **Exports**: `js/export.js` 单文件离线 HTML 打包器与 html2canvas 2x 高清 PNG 画布导出。

## Directory Structure
- `index.html`: 主应用界面
- `js/`: 模块化核心逻辑 (`app.js`, `store.js`, `map.js`, `ui.js`, `routing.js`, `byok.js`, `coord_transform.js`, `export.js`)
- `tests/`: 4-Tier Playwright E2E 无头测试套件与边界压力测试
- `test_runner.html`: 浏览器内自动化测试套件运行器
- `travel_planner_offline.html`: 独立便携离线版

## Verification & Commands
- 本地静态服务: `python3 -m http.server 8080`
- 浏览器测试套件: 访问 `http://localhost:8080/test_runner.html`
- E2E 自动化测试: `uv run --with playwright python tests/test_e2e_headless.py`
