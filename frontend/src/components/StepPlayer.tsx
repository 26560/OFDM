import type { SimulationStore } from "../stores/useSimulation";
import { pct, sci } from "../utils/format";

export function StepPlayer({ store }: { store: SimulationStore }) {
  const step = store.steps[store.currentStep];
  const metrics = store.metrics;

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">OFDM</div>
        <div>
          <h1>OFDM 调制与解调可视化仿真平台</h1>
          <p>{store.mode} · {step?.title || "准备中"}</p>
        </div>
      </div>
      <div className="transport">
        <button className="icon-btn" title="上一步" onClick={store.prevStep}>‹</button>
        <button className="primary-btn" onClick={() => store.setPlaying(!store.playing)}>
          {store.playing ? "暂停" : "自动播放"}
        </button>
        <button className="icon-btn" title="下一步" onClick={store.nextStep}>›</button>
      </div>
      <div className="status-strip">
        <span>BER <strong>{sci(metrics?.ber || 0)}</strong></span>
        <span>EVM <strong>{pct(metrics?.evm || 0, 1)}</strong></span>
        <span>SNR <strong>{metrics?.snrDb ?? "-"} dB</strong></span>
        <span>{store.params?.modulation || "-"}</span>
      </div>
    </header>
  );
}

