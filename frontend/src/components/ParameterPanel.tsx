import type { ChangeEvent } from "react";

import type { OfdmParams } from "../types/simulation";
import type { SimulationStore } from "../stores/useSimulation";
import { clamp, labelBool, sci } from "../utils/format";

export function ParameterPanel({ store }: { store: SimulationStore }) {
  const p = store.params;
  if (!p) {
    return <div id="params"><div className="panel-title">参数设置</div></div>;
  }

  const update = (name: keyof OfdmParams, value: OfdmParams[keyof OfdmParams]) => store.updateParam(name, value, true);
  const rangeNumber = (event: ChangeEvent<HTMLInputElement>) => Number.parseFloat(event.target.value);

  return (
    <div id="params">
      <div className="panel-title">参数设置</div>
      <div className="param-grid">
        <Select label="调制" value={p.modulation} options={["BPSK", "QPSK", "16QAM", "64QAM"]} onChange={(value) => update("modulation", value as OfdmParams["modulation"])} />
        <Select label="FFT 点数" value={String(p.fft_size)} options={["32", "64", "128", "256"]} onChange={(value) => update("fft_size", Number(value))} />
        <Range label="有效子载波" value={p.active_subcarriers} min={4} max={Math.max(8, p.fft_size - 2)} step={2} onChange={(e) => update("active_subcarriers", rangeNumber(e))} />
        <Range label="CP 长度" value={p.cp_length} min={0} max={Math.floor(p.fft_size / 2)} step={1} onChange={(e) => update("cp_length", rangeNumber(e))} />
        <Range label="OFDM 符号数" value={p.symbol_count} min={1} max={24} step={1} onChange={(e) => update("symbol_count", rangeNumber(e))} />
        <Range label="SNR dB" value={p.snr_db} min={-2} max={40} step={1} onChange={(e) => update("snr_db", rangeNumber(e))} />
        <Select label="信道" value={p.channel_type} options={[["ideal", "理想"], ["awgn", "AWGN"], ["multipath", "多径"]]} onChange={(value) => update("channel_type", value as OfdmParams["channel_type"])} />
        <Range label="CFO" value={p.cfo} min={-0.25} max={0.25} step={0.01} onChange={(e) => update("cfo", rangeNumber(e))} />
        <Select label="均衡" value={p.equalizer} options={[["none", "无"], ["ZF", "ZF"], ["MMSE", "MMSE"]]} onChange={(value) => update("equalizer", value as OfdmParams["equalizer"])} />
      </div>
      <div className="toggles">
        <Toggle label="导频" checked={p.pilots_enabled} onChange={(checked) => update("pilots_enabled", checked)} />
        <Toggle label="信道估计" checked={p.channel_estimation_enabled} onChange={(checked) => update("channel_estimation_enabled", checked)} />
        <Toggle label="同步误差演示" checked={p.sync_error_enabled} onChange={(checked) => update("sync_error_enabled", checked)} />
        <Toggle label="扰码/交织" checked={p.coding_interleaving_enabled} onChange={(checked) => update("coding_interleaving_enabled", checked)} />
      </div>
      <div className="button-row">
        <button className="primary-btn" onClick={() => store.runSimulation(p)}>运行仿真</button>
        <button className="ghost-btn" onClick={store.reset}>默认参数</button>
      </div>
      <div className="micro-help">调制阶数越高，每个子载波每次可带更多 bit，但需要更高 SNR。CP 用吞吐换抗多径能力，CFO 会让星座旋转并破坏正交。</div>
      <div className="panel-title compact">内置实验</div>
      <div className="experiments">
        {store.defaults?.experiments.map((exp) => (
          <button className="experiment-btn" key={exp.id} onClick={() => store.runExperiment(exp.id)}>
            <strong>{exp.title}</strong>
            <span>{exp.description}</span>
          </button>
        ))}
      </div>
      {store.experiment && (
        <div className="experiment-result">
          {store.experiment.cases.map((item) => (
            <button className="case-btn" key={item.label} onClick={() => store.loadCase(item.params)}>
              <span>{item.label}</span>
              <strong>BER {sci(item.metrics.ber)} · EVM {(item.metrics.evm * 100).toFixed(1)}%</strong>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Select({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Array<string | [string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => {
          const [val, text] = Array.isArray(option) ? option : [option, option];
          return <option value={val} key={val}>{text}</option>;
        })}
      </select>
    </label>
  );
}

function Range({ label, value, min, max, step, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const safe = clamp(value, min, max);
  return (
    <label className="field">
      <span>{label}<b>{safe}</b></span>
      <input type="range" value={safe} min={min} max={max} step={step} onChange={onChange} />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
      <b>{labelBool(checked)}</b>
    </label>
  );
}

