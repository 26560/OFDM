export function pct(value = 0, digits = 2): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function sci(value = 0): string {
  if (value === 0) return "0";
  if (value < 0.001) return value.toExponential(2);
  return value.toFixed(4);
}

export function labelBool(value: boolean): string {
  return value ? "开启" : "关闭";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number(value)));
}

