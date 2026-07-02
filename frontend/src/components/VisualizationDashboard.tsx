import { useCallback } from "react";

import type { SimulationStore } from "../stores/useSimulation";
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

export function VisualizationDashboard({ store }: { store: SimulationStore }) {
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

  if (!visuals) {
    return <main className="workspace"><section className="main-visual" /></main>;
  }

  return (
    <main className="workspace">
      <section className="main-visual">
        <div className="visual-header">
          <div>
            <span>{step?.group || "OFDM"}</span>
            <h2>{step?.title || "加载中"}</h2>
          </div>
          <p>{step?.plain || ""}</p>
        </div>
        <ChartCanvas draw={drawMain} />
      </section>
      <section className="dashboard-grid">
        <ChartCanvas draw={(canvas) => renderWave(canvas, visuals.rxWaveform || visuals.txWaveform, "接收时域波形")} />
        <ChartCanvas draw={(canvas) => renderSpectrum(canvas, visuals.rxSpectrum || visuals.txSpectrum, "接收信号频谱")} />
        <ChartCanvas draw={(canvas) => renderConstellation(canvas, visuals.postEqualizationConstellation, visuals.idealConstellation, "均衡后星座图")} />
        <ChartCanvas draw={(canvas) => renderResourceGrid(canvas, visuals.resourceGrid, "资源栅格")} />
        <ChartCanvas draw={(canvas) => renderChannel(canvas, visuals.channelFrequency, visuals.channelImpulse, "信道估计")} />
        <ChartCanvas draw={(canvas) => renderBER(canvas, visuals.berCurve, metrics || {}, "BER / EVM")} />
      </section>
    </main>
  );
}

