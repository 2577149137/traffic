# 城市交通拥堵等级预测系统 · Web 版

> 第八届"华为杯"中国研究生人工智能创新大赛 · 开放命题应用创意类
> 项目：基于集成学习的城市交通拥堵等级预测与 SHAP 归因分析

纯前端实现（HTML + JS + SVG），无需后端，双击 `index.html` 即可在浏览器打开。

---

## 版本说明

- **版本时间**：2026-07-22（桌面应用内嵌 Web 版）
- **文件大小**：index.html 86KB / app.js 69KB / data.js 205KB
- **覆盖范围**：全国 305 城市、1000+ 道路、70+ 天气图标

---

## 核心功能

### 1. 监控大屏
- 全国 305 城市实时路网地图（高德地图 SDK）
- 拥堵 / 缓行 / 畅通路段统计卡片
- 实时拥堵指数曲线（ECharts）
- 道路列表 + 拥堵概率热力图

### 2. 道路搜索
- 省 / 市 / 区三级联动选择
- 关键词模糊搜索 + 智能匹配
- 起终点路径规划（BFS 跨城市寻路，双向无向图连通性）
- 途经道路拥堵预测展示

### 3. 天气预报
- 70+ 高质量 SVG 天气图标（含动画版）
- 实时天气 + 7 日预报
- 温度、湿度、风力、空气质量
- cityForecast 缓存机制

### 4. 事件中心
- 热门事件快捷按钮（春运、国庆、演唱会等）
- 实时交通事件流（事故、施工、管制）
- 事件等级 + 影响路段

### 5. 帮助中心
- 核心技术说明
- 模型评估指标
- 操作指引

---

## 视觉特效

| 特效 | 说明 |
|------|------|
| 科技风背景 | 深蓝黑渐变 + 顶部青色 + 底部紫色 + 5 层径向渐变 |
| Canvas 粒子网络 | 60 个粒子自动连线，鼠标交互 |
| 扫描线动画 | 横向流动光线 |
| 网格纹理 | 60px 青色 + 120px 紫色双层网格 |
| 小车动画 | 左下角双向车道，60×30px 现代汽车 SVG，红绿灯同步 |
| 玻璃拟态 | 毛玻璃 + 微边框 + 阴影 |
| 渐变发光 | 青→紫渐变按钮、卡片悬停光晕 |

---

## 文件结构

```
.
├── index.html              # 主入口（HTML + 内联 CSS）
├── README.md               # 本说明文档
├── js/
│   ├── app.js              # 业务逻辑（约 69 KB）
│   └── data.js             # 数据文件（约 205 KB）
├── css/
│   └── style.css           # 样式文件
├── data/
│   └── data.js             # 额外数据文件
└── assets/
    ├── bg/                  # 科技风背景素材（10 种）
    │   ├── tech-dark-gradient.jpg
    │   ├── circuit-board-dark.jpg
    │   ├── matrix-code-dark.jpg
    │   ├── cyber-grid-dark.jpg
    │   ├── digital-network-dark.jpg
    │   ├── data-flow-dark.jpg
    │   ├── futuristic-dark-blue.jpg
    │   ├── grid-pattern.svg
    │   ├── glow-orbs.svg
    │   └── gradient-cyber.svg
    ├── weather/             # 天气图标 70+ 个
    │   ├── *.svg            # 静态图标
    │   └── animated/        # 动态图标
    ├── icons/               # 车辆 SVG 图标
    │   ├── car_red.svg
    │   ├── car_yellow.svg
    │   ├── car_green.svg
    │   ├── traffic_light_red.svg
    │   ├── traffic_light_green.svg
    │   └── traffic_light_yellow.svg
    └── openmoji/            # OpenMoji 车辆图标
        ├── car.svg
        ├── taxi.svg
        ├── bus.svg
        ├── police-car.svg
        ├── sport-utility-vehicle.svg
        ├── delivery-truck.svg
        └── recreational-vehicle.svg
```

---

## 运行方式

### 方式 1：双击直接打开
直接双击 `index.html`，默认浏览器打开即可。

### 方式 2：本地服务器（推荐）
```bash
# 在本目录下启动 HTTP 服务
python -m http.server 8000
# 浏览器访问 http://localhost:8000/index.html
```

### 方式 3：部署到静态托管
- GitHub Pages
- Netlify / Vercel
- 任意 Web 服务器（Nginx / Apache）

---

## 技术栈

| 依赖 | 版本 | 用途 | 引用方式 |
|------|------|------|----------|
| Tailwind CSS | 生产版 CDN | 原子化 CSS | cdn.tailwindcss.com |
| ECharts | 5.5.0 | 图表 | jsdelivr CDN |
| Font Awesome | 6.5.1 | 图标 | cdnjs |
| Google Fonts | - | Inter + Noto Sans SC | Google Fonts |
| 高德地图 JS API | - | 地图 | 需联网 |

**浏览器要求**：现代浏览器（Chrome / Edge / Firefox），需联网加载 CDN。

---

## 数据说明

- 路网数据：模拟数据（全国 305 城市）
- 道路连通性：双向无向图，环形基础连通 + BFS 跨城市寻路
- 模型对比：项目真实训练结果
- 最优模型：LightGBM，准确率 91.93%
- 天气数据：模拟数据 + 缓存

---

## 项目背景

- **参赛单位**：个人参赛
- **大赛名称**：第八届"华为杯"中国研究生人工智能创新大赛
- **赛道**：开放命题 · 应用创意类
- **核心模型**：LightGBM（部署）+ Dynamic-Gating（理论创新）
- **特征维度**：18 维工程特征
- **SHAP 可解释性**：全局 + 局部归因

---

## 代码质量特性

- ✅ XSS 防护（escapeHtml + 事件委托）
- ✅ 公共函数提取（getRoadColor / getRoadProbability / formatCityName）
- ✅ 城市名后缀统一处理（直辖市 / 特区）
- ✅ planRouteTimer 防止竞态
- ✅ initMap try/catch + AMap 存在检查
- ✅ dropdownHideTimer 支持立即隐藏
- ✅ console 不完全屏蔽（保留 error/warn）
- ✅ Tailwind 生产版本
- ✅ WebGL: false 解决地图警告

---

## 验证方式

在浏览器中按 `Ctrl + Shift + V` 打开验证报告，自动检查：
1. 数据覆盖率
2. 数据质量
3. 道路邻接关系
4. 图连通性
5. 路径查找
6. 跨城市寻路
