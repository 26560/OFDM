import type { DefaultsPayload, ExperimentPayload, OfdmParams, SimulationResult } from "../types/simulation";

export async function getDefaults(): Promise<DefaultsPayload> {
  return request("/api/defaults");
}

export async function simulate(params: OfdmParams): Promise<SimulationResult> {
  return request("/api/simulate", { method: "POST", body: { params } });
}

export async function runExperiment(experiment: string, params: OfdmParams): Promise<ExperimentPayload> {
  return request("/api/experiment", { method: "POST", body: { experiment, params } });
}

async function request<T>(url: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const init: RequestInit = {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json" },
  };
  if (options.body) init.body = JSON.stringify(options.body);
  const response = await fetch(url, init);
  const payload = await response.json();
  if (!response.ok || payload.error) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  return payload as T;
}

