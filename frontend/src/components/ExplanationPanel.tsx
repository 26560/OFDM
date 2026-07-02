import type { SimulationStore } from "../stores/useSimulation";

export function ExplanationPanel({ store }: { store: SimulationStore }) {
  const step = store.steps[store.currentStep];
  if (!step) {
    return (
      <div id="explain">
        <div className="panel-title">步骤说明</div>
        <p>正在准备仿真数据...</p>
      </div>
    );
  }
  return (
    <div id="explain">
      <div className="panel-title">步骤说明</div>
      <div className="step-badge">{step.group} · 第 {store.currentStep + 1}/{store.steps.length} 步</div>
      <h2>{step.title}</h2>
      <div className="io-grid">
        <div><span>输入</span><strong>{step.input || "上一步输出"}</strong></div>
        <div><span>输出</span><strong>{step.output || "本步骤结果"}</strong></div>
      </div>
      <section className="explain plain">
        <h3>奶奶版解释</h3>
        <p>{step.plain}</p>
      </section>
      <section className="explain engineering">
        <h3>工程版解释</h3>
        <p>{step.engineering}</p>
        <code>{step.formula}</code>
      </section>
      <section className="explain impact">
        <h3>性能影响</h3>
        <p>{step.impact}</p>
      </section>
    </div>
  );
}

