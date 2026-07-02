import type { SimulationStore } from "../stores/useSimulation";
import type { StepSnapshot } from "../types/simulation";

export function PipelineTimeline({ store }: { store: SimulationStore }) {
  const groups = groupBy(store.steps, (step) => step.group || "流程");
  return (
    <aside className="left-panel">
      <div className="panel-title">OFDM 全流程</div>
      <div className="timeline">
        {Object.entries(groups).map(([group, items]) => (
          <section className="timeline-group" key={group}>
            <h3>{group}</h3>
            {items.map((step) => {
              const index = store.steps.indexOf(step);
              return (
                <button
                  className={`timeline-step ${index === store.currentStep ? "active" : ""} ${index < store.currentStep ? "done" : ""}`}
                  key={step.id}
                  onClick={() => store.setStep(index)}
                >
                  <span>{index + 1}</span>
                  <strong>{step.title}</strong>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </aside>
  );
}

function groupBy(items: StepSnapshot[], keyFn: (item: StepSnapshot) => string) {
  return items.reduce<Record<string, StepSnapshot[]>>((groups, item) => {
    const key = keyFn(item);
    groups[key] = groups[key] || [];
    groups[key].push(item);
    return groups;
  }, {});
}

