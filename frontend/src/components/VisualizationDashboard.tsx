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
  renderRemoveCp,
  renderResourceGrid,
  renderResourceGridStage,
  renderScrambleCompare,
  renderSerialParallel,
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
    drawStepMain(canvas, step.id, step.focus, step.title, visuals, metrics);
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

function drawStepMain(
  canvas: HTMLCanvasElement,
  stepId: string,
  focus: string | undefined,
  title: string,
  visuals: Visuals,
  metrics?: Partial<Metrics>,
) {
  if (stepId === "serial_parallel") {
    renderSerialParallel(canvas, visuals.mappedConstellation, visuals.resourceGrid, title);
  } else if (stepId === "scramble") {
    renderScrambleCompare(canvas, visuals.scrambleCompare, title);
  } else if (stepId === "resource_grid") {
    renderResourceGridStage(canvas, visuals.resourceGrid, "allocation", title);
  } else if (stepId === "pilots") {
    renderResourceGridStage(canvas, visuals.resourceGrid, "pilots", title);
  } else if (stepId === "remove_cp") {
    renderRemoveCp(canvas, visuals.cpCompare, title);
  } else if (stepId === "sync") {
    renderWave(canvas, visuals.rxWaveform, title);
  } else if (focus === "bits") {
    renderBits(canvas, stepId === "recover" ? visuals.rxBits : visuals.bits, title);
  } else if (focus === "resource") {
    renderResourceGrid(canvas, visuals.resourceGrid, title);
  } else if (focus === "constellation") {
    renderConstellation(canvas, stepId === "qam" ? visuals.mappedConstellation : visuals.postEqualizationConstellation, visuals.idealConstellation, title);
  } else if (focus === "cp") {
    renderCpCompare(canvas, visuals.cpCompare, title);
  } else if (focus === "channel") {
    renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, title);
  } else if (focus === "frequency") {
    renderSpectrum(canvas, visuals.rxSpectrum, title);
  } else if (focus === "equalized") {
    renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, title);
  } else if (focus === "metrics") {
    renderBER(canvas, visuals.berCurve, metrics || {}, title);
  } else {
    renderWave(canvas, stepId === "channel" ? visuals.rxWaveform : visuals.txWaveform, title);
  }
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
    if (stepId === "scramble") {
      return [
        {
          id: "ber",
          title: "BER / EVM",
          draw: (canvas) => renderBER(canvas, visuals.berCurve, metrics || {}, "BER / EVM"),
        },
        {
          id: "source-bits",
          title: "输入比特参考",
          draw: (canvas) => renderBits(canvas, visuals.scrambleCompare.inputBits, "输入比特参考"),
        },
      ];
    }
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
    if (stepId === "serial_parallel") {
      return [
        {
          id: "serial-parallel",
          title: "串并分块",
          draw: (canvas) => renderSerialParallel(canvas, visuals.mappedConstellation, visuals.resourceGrid, "串并分块"),
        },
        {
          id: "mapped-constellation",
          title: "映射后的 QAM 符号",
          draw: (canvas) => renderConstellation(canvas, visuals.mappedConstellation, visuals.idealConstellation, "映射后的 QAM 符号"),
        },
        {
          id: "allocation-preview",
          title: "下一步资源位置",
          draw: (canvas) => renderResourceGridStage(canvas, visuals.resourceGrid, "allocation", "下一步资源位置"),
        },
      ];
    }
    return [
      {
        id: "resource-grid",
        title: stepId === "pilots" ? "导频插入后" : "数据资源分配",
        draw: (canvas) => renderResourceGridStage(canvas, visuals.resourceGrid, stepId === "pilots" ? "pilots" : "allocation", stepId === "pilots" ? "导频插入后" : "数据资源分配"),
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
        id: stepId === "remove_cp" ? "remove-cp" : "ifft-time",
        title: stepId === "remove_cp" ? "去 CP 窗口" : "IFFT 后时域波形",
        draw: (canvas) => stepId === "remove_cp" ? renderRemoveCp(canvas, visuals.cpCompare, "去 CP 窗口") : renderWave(canvas, visuals.ifftTime, "IFFT 后时域波形"),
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
