import { useCallback, useMemo, useState } from "react";

import type { SimulationStore } from "../stores/useSimulation";
import type { Metrics, Visuals } from "../types/simulation";
import { ChartCanvas } from "../visualizations/ChartCanvas";
import {
  renderBER,
  renderBits,
  renderChannel,
  renderConstellation,
  renderCpCompare,
  renderResourceGrid,
  renderSpectrum,
  renderWave,
} from "../visualizations/renderers";

type ChartSpec = {
  id: string;
  title: string;
  draw: (canvas: HTMLCanvasElement) => void;
};

export function VisualizationDashboard({ store }: { store: SimulationStore }) {
  const [engineeringDashboard, setEngineeringDashboard] = useState(false);
  const step = store.steps[store.currentStep];
  const visuals = store.result?.visuals;
  const metrics = store.metrics;

  const drawMain = useCallback((canvas: HTMLCanvasElement) => {
    if (!visuals || !step) return;
    const focus = step.focus;
    if (focus === "bits") renderBits(canvas, step.id === "recover" ? visuals.rxBits : visuals.bits, step.title);
    else if (focus === "resource") renderResourceGrid(canvas, visuals.resourceGrid, step.title);
    else if (focus === "constellation") renderConstellation(canvas, step.id === "qam" ? visuals.mappedConstellation : visuals.postEqualizationConstellation, visuals.idealConstellation, step.title);
    else if (focus === "cp") renderCpCompare(canvas, visuals.cpCompare, step.title);
    else if (focus === "channel") renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, step.title);
    else if (focus === "frequency") renderSpectrum(canvas, visuals.rxSpectrum, step.title);
    else if (focus === "equalized") renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, step.title);
    else if (focus === "metrics") renderBER(canvas, visuals.berCurve, metrics || {}, step.title);
    else renderWave(canvas, step.id === "channel" ? visuals.rxWaveform : visuals.txWaveform, step.title);
  }, [metrics, step, visuals]);

  const relatedCharts = useMemo(() => {
    if (!step || !visuals) return [];
    return engineeringDashboard
      ? buildEngineeringCharts(visuals, metrics)
      : buildContextCharts(step.id, step.focus, visuals, metrics);
  }, [engineeringDashboard, metrics, step, visuals]);

  if (!visuals) {
    return <main className="workspace"><section className="main-visual" /></main>;
  }

  const isBitStep = step?.focus === "bits";

  return (
    <main className={`workspace ${isBitStep ? "bit-workspace" : ""}`}>
      <section className={`main-visual ${isBitStep ? "bit-main-visual" : ""}`}>
        <div className="visual-header">
          <div>
            <span>{step?.group || "OFDM"}</span>
            <h2>{step?.title || "加载中"}</h2>
          </div>
          <p>{step?.plain || ""}</p>
        </div>
        <ChartCanvas draw={drawMain} />
      </section>
      <section className="related-panel">
        <div className="related-header">
          <div>
            <span>{store.mode === "实验模式" && store.experiment ? "实验对比" : "相关观察图"}</span>
            <p>{engineeringDashboard ? "完整工程仪表盘" : "只保留和当前步骤最相关的辅助图"}</p>
          </div>
          <button
            aria-pressed={engineeringDashboard}
            className={`dashboard-toggle ${engineeringDashboard ? "active" : ""}`}
            onClick={() => setEngineeringDashboard((current) => !current)}
          >
            工程仪表盘
          </button>
        </div>
        {store.mode === "实验模式" && store.experiment && !engineeringDashboard ? (
          <div className="experiment-compare-grid">
            {store.experiment.cases.map((item) => (
              <article className="experiment-compare-card" key={item.label}>
                <div className="experiment-card-header">
                  <strong>{item.label}</strong>
                  <span>BER {formatMetric(item.metrics.ber)} · EVM {(item.metrics.evm * 100).toFixed(1)}%</span>
                </div>
                <ChartCanvas draw={(canvas) => renderConstellation(canvas, item.visuals.postEqualizationConstellation, item.visuals.idealConstellation, item.label)} />
              </article>
            ))}
          </div>
        ) : (
          <div className={`context-grid ${engineeringDashboard ? "engineering-grid" : ""}`}>
            {relatedCharts.map((chart) => (
              <article className="context-card" key={chart.id}>
                <ChartCanvas draw={chart.draw} />
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function buildEngineeringCharts(visuals: Visuals, metrics?: Partial<Metrics>): ChartSpec[] {
  return [
    {
      id: "rx-waveform",
      title: "接收时域波形",
      draw: (canvas) => renderWave(canvas, visuals.rxWaveform || visuals.txWaveform, "接收时域波形"),
    },
    {
      id: "rx-spectrum",
      title: "接收信号频谱",
      draw: (canvas) => renderSpectrum(canvas, visuals.rxSpectrum || visuals.txSpectrum, "接收信号频谱"),
    },
    {
      id: "post-constellation",
      title: "均衡后星座图",
      draw: (canvas) => renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, "均衡后星座图"),
    },
    {
      id: "resource-grid",
      title: "资源栅格",
      draw: (canvas) => renderResourceGrid(canvas, visuals.resourceGrid, "资源栅格"),
    },
    {
      id: "channel-estimation",
      title: "信道估计",
      draw: (canvas) => renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, "信道估计"),
    },
    {
      id: "ber",
      title: "BER / EVM",
      draw: (canvas) => renderBER(canvas, visuals.berCurve, metrics || {}, "BER / EVM"),
    },
  ];
}

function buildContextCharts(stepId: string, focus: string | undefined, visuals: Visuals, metrics?: Partial<Metrics>): ChartSpec[] {
  if (focus === "bits" || stepId === "source" || stepId === "recover" || stepId === "scramble") {
    return [
      {
        id: "tx-bits",
        title: "发送比特流",
        draw: (canvas) => renderBits(canvas, visuals.bits, "发送比特流"),
      },
      {
        id: "rx-bits",
        title: "恢复比特与错误点",
        draw: (canvas) => renderBits(canvas, visuals.rxBits, "恢复比特与错误点"),
      },
      {
        id: "ber",
        title: "BER / EVM",
        draw: (canvas) => renderBER(canvas, visuals.berCurve, metrics || {}, "BER / EVM"),
      },
    ];
  }

  if (focus === "constellation" || focus === "equalized" || ["qam", "equalize", "demod"].includes(stepId)) {
    return [
      {
        id: "ideal-constellation",
        title: "理想星座",
        draw: (canvas) => renderConstellation(canvas, [], visuals.idealConstellation, "理想星座"),
      },
      {
        id: "pre-equalization",
        title: "均衡前星座",
        draw: (canvas) => renderConstellation(canvas, visuals.preEqualizationConstellation, visuals.idealConstellation, "均衡前星座"),
      },
      {
        id: "post-equalization",
        title: "均衡后星座",
        draw: (canvas) => renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, "均衡后星座"),
      },
    ];
  }

  if (focus === "resource" || ["serial_parallel", "resource_grid", "pilots"].includes(stepId)) {
    return [
      {
        id: "resource-grid",
        title: "资源栅格",
        draw: (canvas) => renderResourceGrid(canvas, visuals.resourceGrid, "资源栅格"),
      },
      {
        id: "ifft-frequency",
        title: "IFFT 前频域符号",
        draw: (canvas) => renderConstellation(canvas, visuals.ifftFrequency, [], "IFFT 前频域符号"),
      },
      {
        id: "channel-estimation",
        title: "信道估计",
        draw: (canvas) => renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, "信道估计"),
      },
    ];
  }

  if (focus === "time" || focus === "cp" || focus === "waveform" || ["ifft", "cp", "tx_waveform", "remove_cp", "sync"].includes(stepId)) {
    return [
      {
        id: "ifft-time",
        title: "IFFT 后时域波形",
        draw: (canvas) => renderWave(canvas, visuals.ifftTime, "IFFT 后时域波形"),
      },
      {
        id: "cp-compare",
        title: "CP 前后对比",
        draw: (canvas) => renderCpCompare(canvas, visuals.cpCompare, "CP 前后对比"),
      },
      {
        id: "rx-waveform",
        title: "接收时域波形",
        draw: (canvas) => renderWave(canvas, visuals.rxWaveform, "接收时域波形"),
      },
    ];
  }

  if (focus === "channel" || focus === "frequency" || ["channel", "fft", "channel_estimation"].includes(stepId)) {
    return [
      {
        id: "channel-response",
        title: "信道冲激/频率响应",
        draw: (canvas) => renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, "信道冲激/频率响应"),
      },
      {
        id: "rx-spectrum",
        title: "接收信号频谱",
        draw: (canvas) => renderSpectrum(canvas, visuals.rxSpectrum, "接收信号频谱"),
      },
      {
        id: "pre-equalization",
        title: "FFT 后子载波",
        draw: (canvas) => renderConstellation(canvas, visuals.preEqualizationConstellation, visuals.idealConstellation, "FFT 后子载波"),
      },
    ];
  }

  if (focus === "metrics" || stepId === "metrics") {
    return [
      {
        id: "ber",
        title: "BER 曲线",
        draw: (canvas) => renderBER(canvas, visuals.berCurve, metrics || {}, "BER 曲线"),
      },
      {
        id: "post-equalization",
        title: "最终星座",
        draw: (canvas) => renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, "最终星座"),
      },
      {
        id: "rx-bits",
        title: "错误比特标记",
        draw: (canvas) => renderBits(canvas, visuals.rxBits, "错误比特标记"),
      },
    ];
  }

  return buildEngineeringCharts(visuals, metrics).slice(0, 3);
}

function formatMetric(value = 0) {
  if (value === 0) return "0";
  if (value < 0.001) return value.toExponential(2);
  return value.toFixed(4);
}
