# OFDM 调制与解调可视化仿真平台

一个面向教学与工程学习的 OFDM Web 仿真系统。平台用真实 NumPy 仿真数据驱动前端图表，展示从比特输入、调制、IFFT、循环前缀、信道、同步、FFT、信道估计、均衡、解调到 BER/EVM 统计的完整流程。

## 项目结构

```text
.
├── backend
│   ├── api                 # FastAPI 路由
│   ├── config              # 默认参数与限制
│   ├── models              # 后续可扩展请求/响应模型
│   ├── services            # 仿真任务、实验组织
│   ├── simulation          # OFDM 核心算法
│   └── utils               # 复数序列 JSON 化等工具
├── frontend
│   ├── index.html
│   ├── styles.css
│   └── src
│       ├── components      # AppShell、时间线、参数面板、解释面板
│       ├── simulation      # API 适配层
│       ├── stores          # React 状态 hook
│       ├── types           # TypeScript 类型
│       ├── utils           # 格式化工具
│       └── visualizations  # Canvas 图表渲染
├── requirements.txt
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 启动

```bash
python -m venv .venv
.venv/bin/pip install -r requirements.txt
npm install
```

分别启动后端和前端：

```bash
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
npm run dev
```

打开：

```text
http://127.0.0.1:5173
```

## 已实现功能

- 自动播放：按 OFDM 链路逐步展示 18 个处理步骤。
- 逐步浏览：左侧流程树支持任意步骤跳转。
- 参数调节：BPSK/QPSK/16QAM/64QAM、FFT 点数、有效子载波、CP 长度、符号数、SNR、信道类型、CFO、均衡方式、导频、信道估计、同步误差、扰码/交织。
- 可视化：比特流、星座图、资源栅格、IFFT 前频域分布、IFFT 后时域波形、CP 对比、发射/接收频谱、信道冲激响应、信道频率响应、FFT 后子载波、均衡前后星座、信道估计、BER/EVM、SNR-BER 曲线。
- 双层解释：每一步都有“奶奶版解释”和“工程版解释”，并展示输入、输出、公式和性能影响。
- 内置实验：CP 作用、SNR 影响、调制阶数影响、多径与均衡、导频与信道估计、CFO 影响。

## API

- `GET /api/defaults`：默认参数、流程步骤、实验列表。
- `GET /api/steps`：OFDM 步骤说明。
- `POST /api/simulate`：运行完整 OFDM 仿真。
- `POST /api/experiment`：运行指定内置实验。
- `POST /api/sweep`：扫描 SNR 并返回 BER/EVM 曲线。

示例：

```bash
curl -X POST http://127.0.0.1:8000/api/simulate \
  -H 'Content-Type: application/json' \
  -d '{"params":{"modulation":"16QAM","snr_db":18,"channel_type":"multipath","equalizer":"MMSE"}}'
```

## 仿真说明

第一版使用简化但完整的基带 OFDM 模型：

- 发射端：随机 bit、可选扰码/交织、QAM/PSK 映射、串并转换、资源栅格、导频、IFFT、CP、发射波形。
- 信道：理想、AWGN、多径、可选 CFO、可选同步误差演示。
- 接收端：简化同步、去 CP、FFT、导频信道估计、ZF/MMSE 均衡、最近邻解调、BER/EVM 统计。

## 后续扩展方向

- 加入卷积码、LDPC、CRC、HARQ 等编码链路。
- 增加 Schmidl-Cox 同步、CFO 估计与补偿。
- 支持更真实的导频图样、二维时频插值和移动信道。
- 加入 PAPR、功放非线性、窗函数、频谱模板展示。
- 增加 WebSocket 仿真任务、参数扫描队列和结果持久化。
- 用 ECharts/Plotly 替换或增强部分 Canvas 图表的交互能力。

