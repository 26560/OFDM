import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getDefaults, runExperiment, simulate } from "../simulation/api";
import type { DefaultsPayload, ExperimentPayload, OfdmParams, SimulationResult } from "../types/simulation";

export type Mode = "总览模式" | "逐步模式" | "实验模式";

export function useSimulation() {
  const [defaults, setDefaults] = useState<DefaultsPayload | null>(null);
  const [params, setParams] = useState<OfdmParams | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [experiment, setExperiment] = useState<ExperimentPayload | null>(null);
  const [currentStep, setCurrentStepState] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Mode>("总览模式");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debounceRef = useRef<number | null>(null);

  const runSimulation = useCallback(async (nextParams?: OfdmParams) => {
    const input = nextParams || params;
    if (!input) return;
    setLoading(true);
    setError("");
    try {
      const payload = await simulate(input);
      setResult(payload);
      setParams(payload.params);
      setExperiment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const payload = await getDefaults();
        if (!mounted) return;
        setDefaults(payload);
        setParams(payload.params);
        const simulation = await simulate(payload.params);
        if (!mounted) return;
        setResult(simulation);
        setParams(simulation.params);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      setCurrentStepState((step) => {
        const max = Math.max(0, (result?.snapshots.length || 1) - 1);
        return step >= max ? 0 : step + 1;
      });
    }, 1600);
    return () => window.clearInterval(timer);
  }, [playing, result?.snapshots.length]);

  const updateParam = useCallback((name: keyof OfdmParams, value: OfdmParams[keyof OfdmParams], rerun = true) => {
    setParams((current) => {
      if (!current) return current;
      const next = { ...current, [name]: value } as OfdmParams;
      if (rerun) {
        if (debounceRef.current) window.clearTimeout(debounceRef.current);
        debounceRef.current = window.setTimeout(() => runSimulation(next), 420);
      }
      return next;
    });
  }, [runSimulation]);

  const setStep = useCallback((index: number, nextMode: Mode = "逐步模式") => {
    setMode(nextMode);
    setCurrentStepState(() => {
      const max = Math.max(0, (result?.snapshots.length || 1) - 1);
      return Math.min(max, Math.max(0, index));
    });
  }, [result?.snapshots.length]);

  const runExperimentById = useCallback(async (id: string) => {
    if (!params) return;
    setLoading(true);
    setError("");
    setMode("实验模式");
    try {
      setExperiment(await runExperiment(id, params));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [params]);

  const value = useMemo(() => ({
    defaults,
    params,
    result,
    experiment,
    currentStep,
    playing,
    mode,
    loading,
    error,
    steps: result?.snapshots || defaults?.steps || [],
    metrics: result?.metrics,
    setPlaying,
    setStep,
    prevStep: () => setStep(currentStep - 1),
    nextStep: () => setStep(currentStep + 1),
    updateParam,
    runSimulation,
    runExperiment: runExperimentById,
    loadCase: (caseParams: OfdmParams) => runSimulation(caseParams),
    reset: () => defaults && runSimulation(defaults.params),
  }), [
    defaults,
    params,
    result,
    experiment,
    currentStep,
    playing,
    mode,
    loading,
    error,
    setStep,
    updateParam,
    runSimulation,
    runExperimentById,
  ]);

  return value;
}

export type SimulationStore = ReturnType<typeof useSimulation>;

