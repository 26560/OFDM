import { ExplanationPanel } from "./components/ExplanationPanel";
import { ParameterPanel } from "./components/ParameterPanel";
import { PipelineTimeline } from "./components/PipelineTimeline";
import { StepPlayer } from "./components/StepPlayer";
import { VisualizationDashboard } from "./components/VisualizationDashboard";
import { useSimulation } from "./stores/useSimulation";

export function App() {
  const store = useSimulation();
  return (
    <div className="app-shell">
      <StepPlayer store={store} />
      <PipelineTimeline store={store} />
      <VisualizationDashboard store={store} />
      <aside className="right-panel">
        <ParameterPanel store={store} />
        <ExplanationPanel store={store} />
      </aside>
      <div className={`toast ${store.loading || store.error ? "show" : ""} ${store.error ? "error" : ""}`}>
        {store.loading ? "正在运行 OFDM 仿真..." : store.error}
      </div>
    </div>
  );
}

