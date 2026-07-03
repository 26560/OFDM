export type Modulation = "BPSK" | "QPSK" | "16QAM" | "64QAM";
export type ChannelType = "ideal" | "awgn" | "multipath";
export type Equalizer = "none" | "ZF" | "MMSE";

export interface OfdmParams {
  modulation: Modulation;
  fft_size: number;
  active_subcarriers: number;
  cp_length: number;
  symbol_count: number;
  snr_db: number;
  channel_type: ChannelType;
  cfo: number;
  equalizer: Equalizer;
  pilots_enabled: boolean;
  channel_estimation_enabled: boolean;
  sync_error_enabled: boolean;
  coding_interleaving_enabled: boolean;
  seed: number;
}

export interface StepSnapshot {
  id: string;
  group: string;
  title: string;
  plain: string;
  engineering: string;
  formula: string;
  impact: string;
  input?: string;
  output?: string;
  focus?: string;
  extra?: Record<string, unknown>;
}

export interface Metrics {
  ber: number;
  errors: number;
  bitCount: number;
  sourceBitCount: number;
  evm: number;
  snrDb: number;
  dataSubcarriers: number;
  pilotSubcarriers: number;
  throughputBitsPerFrame: number;
}

export interface ComplexPoint {
  x: number;
  y: number;
  mag?: number;
  label?: string;
}

export interface DecisionPoint extends ComplexPoint {
  referenceLabel?: string;
  error?: boolean;
}

export interface WavePoint {
  x: number;
  real: number;
  imag: number;
  mag: number;
}

export interface ResourceCell {
  symbol: number;
  subcarrier: number;
  kind: "data" | "pilot" | "guard" | "dc" | "active";
}

export interface Visuals {
  sourceBits: Array<{ x: number; y: number; error?: boolean }>;
  bits: Array<{ x: number; y: number; error?: boolean }>;
  txBits: Array<{ x: number; y: number; error?: boolean }>;
  demodBits: Array<{ x: number; y: number; error?: boolean }>;
  decisionSymbols: DecisionPoint[];
  rxBits: Array<{ x: number; y: number; error?: boolean }>;
  scrambleCompare: {
    enabled: boolean;
    inputBits: Array<{ x: number; y: number; error?: boolean }>;
    outputBits: Array<{ x: number; y: number; error?: boolean }>;
    changedCount: number;
  };
  idealConstellation: ComplexPoint[];
  mappedConstellation: ComplexPoint[];
  preEqualizationConstellation: ComplexPoint[];
  postEqualizationConstellation: ComplexPoint[];
  resourceGrid: ResourceCell[];
  ifftFrequency: ComplexPoint[];
  ifftTime: WavePoint[];
  cpCompare: { without: WavePoint[]; with: WavePoint[]; cpLength: number };
  txWaveform: WavePoint[];
  rxWaveform: WavePoint[];
  txSpectrum: Array<{ x: number; y: number }>;
  rxSpectrum: Array<{ x: number; y: number }>;
  channelImpulse: WavePoint[];
  channelFrequency: Array<{ x: number; true: number; estimated: number }>;
  fftBins: ComplexPoint[];
  equalizedBins: ComplexPoint[];
  berCurve: Array<{ snr: number; ber: number; evm: number }>;
}

export interface SimulationResult {
  params: OfdmParams;
  steps: StepSnapshot[];
  snapshots: StepSnapshot[];
  visuals: Visuals;
  metrics: Metrics;
}

export interface ExperimentInfo {
  id: string;
  title: string;
  description: string;
}

export interface DefaultsPayload {
  params: OfdmParams;
  limits: Record<string, unknown>;
  steps: StepSnapshot[];
  experiments: ExperimentInfo[];
}

export interface ExperimentPayload {
  experiment: string;
  cases: Array<{
    label: string;
    params: OfdmParams;
    metrics: Metrics;
    visuals: Visuals;
  }>;
}
