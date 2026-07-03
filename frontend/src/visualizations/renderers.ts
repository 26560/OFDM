import type { ComplexPoint, DecisionPoint, Metrics, ResourceCell, Visuals, WavePoint } from "../types/simulation";

const COLORS = {
  ink: "#263238",
  muted: "#70808a",
  grid: "#d8e0e6",
  data: "#2f80ed",
  pilot: "#f2a900",
  guard: "#d3dae0",
  dc: "#e24b5a",
  green: "#2a9d65",
  red: "#d94d45",
  purple: "#7952b3",
  reserved: "#9dd7b6",
};

type Ctx = CanvasRenderingContext2D;
type Area = { left: number; right: number; top: number; bottom: number };
type Series = Array<{ x: number; y: number }>;
export type SequenceWindow = { start: number; size: number };
type DecisionConstellationOptions = {
  compact?: boolean;
  labels?: "auto" | "none";
};

type BitPoint = { x: number; y: number; error?: boolean };
const BIT_RIBBON_LABEL_WIDTH = 38;

function clampWindow(total: number, window?: SequenceWindow) {
  const safeTotal = Math.max(0, total);
  const size = Math.max(1, Math.min(window?.size || Math.min(96, safeTotal || 96), safeTotal || 1));
  const start = Math.max(0, Math.min(window?.start || 0, Math.max(0, safeTotal - size)));
  return { start, end: Math.min(safeTotal, start + size), size };
}

function setup(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(320, rect.width * ratio);
  canvas.height = Math.max(220, rect.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.font = "12px system-ui, sans-serif";
  return { ctx, width: rect.width, height: rect.height };
}

function frame(ctx: Ctx, width: number, height: number, title: string) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = COLORS.grid;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  ctx.fillStyle = COLORS.ink;
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText(title, 14, 22);
}

function plotArea(width: number, height: number): Area {
  return { left: 44, right: width - 18, top: 48, bottom: height - 26 };
}

function drawAxes(ctx: Ctx, area: Area) {
  ctx.strokeStyle = COLORS.grid;
  ctx.beginPath();
  ctx.moveTo(area.left, area.top);
  ctx.lineTo(area.left, area.bottom);
  ctx.lineTo(area.right, area.bottom);
  ctx.stroke();
}

function range(values: number[], fallback: [number, number] = [-1, 1]): [number, number] {
  if (!values.length) return fallback;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (Math.abs(max - min) < 1e-9) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.08;
  return [min - pad, max + pad];
}

function drawLine(ctx: Ctx, points: Series, area: Area, color: string, width = 1.7) {
  if (!points.length) return;
  const [xmin, xmax] = range(points.map((p) => p.x));
  const [ymin, ymax] = range(points.map((p) => p.y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = area.left + ((p.x - xmin) / (xmax - xmin)) * (area.right - area.left);
    const y = area.bottom - ((p.y - ymin) / (ymax - ymin)) * (area.bottom - area.top);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function drawMappedLine(
  ctx: Ctx,
  points: Series,
  map: { sx: (x: number) => number; sy: (y: number) => number },
  color: string,
  width = 1.7,
) {
  if (!points.length) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = map.sx(p.x);
    const y = map.sy(p.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function percentile(values: number[], ratio: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * ratio)));
  return sorted[index];
}

function robustAxisRange(values: number[], idealValues: number[]): [number, number] {
  const all = [...values, ...idealValues];
  if (!all.length) return [-1, 1];
  const idealMin = idealValues.length ? Math.min(...idealValues) : Math.min(...all);
  const idealMax = idealValues.length ? Math.max(...idealValues) : Math.max(...all);
  const bodyAbs = percentile(values.map((value) => Math.abs(value)), 0.95);
  const bodyLimit = Math.max(bodyAbs * 1.18, Math.abs(idealMin) * 1.22, Math.abs(idealMax) * 1.22, 0.9);
  const min = Math.min(-bodyLimit, idealMin * 1.18);
  const max = Math.max(bodyLimit, idealMax * 1.18);
  const span = max - min;
  return [min - span * 0.06, max + span * 0.06];
}

function decisionPlotArea(width: number, height: number, options: DecisionConstellationOptions = {}): Area {
  const frameArea = options.compact
    ? plotArea(width, height)
    : { left: 44, right: width - 18, top: 54, bottom: height - 42 };
  const markerPad = options.compact ? 10 : 12;
  const labelPad = options.labels === "none" ? 4 : options.compact ? 8 : 14;
  return {
    left: frameArea.left + markerPad,
    right: frameArea.right - markerPad - labelPad,
    top: frameArea.top + markerPad,
    bottom: frameArea.bottom - markerPad,
  };
}

function drawDiamond(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  ctx.stroke();
}

function legend(ctx: Ctx, x: number, y: number, items: Array<[string, string]>) {
  let offset = 0;
  ctx.font = "12px system-ui, sans-serif";
  for (const [text, color] of items) {
    ctx.fillStyle = color;
    ctx.fillRect(x + offset, y, 10, 10);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(text, x + offset + 14, y + 10);
    offset += text.length * 14 + 42;
  }
}

export function renderBits(canvas: HTMLCanvasElement, data: Visuals["bits"], title = "比特流", window?: SequenceWindow) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = { ...plotArea(width, height), left: 24, right: width - 18, top: 58, bottom: height - 30 };
  const count = data?.length || 0;
  const win = clampWindow(count, window);
  const gap = 34;
  const fullHeight = Math.max(58, Math.min(82, (area.bottom - area.top - gap) * 0.42));
  const fullArea = { ...area, bottom: area.top + fullHeight };
  const zoomArea = { ...area, top: fullArea.bottom + gap };

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(`完整序列 ${count} bit`, area.left, fullArea.top - 10);
  drawBitLanes(ctx, data || [], fullArea, { selection: win, dense: true });
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(`短窗口 ${win.start + 1}-${win.end}`, area.left, zoomArea.top - 10);
  drawBitLanes(ctx, (data || []).slice(win.start, win.end), zoomArea, { dense: false });
  legend(ctx, area.left + 34, area.bottom + 4, [["bit=1", COLORS.data], ["bit=0", "#94a3b8"], ["错误", COLORS.red]]);
}

export function renderBitErrors(canvas: HTMLCanvasElement, data: Visuals["bits"], title = "错误标记", window?: SequenceWindow) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = { ...plotArea(width, height), left: 28, right: width - 22, top: 62, bottom: height - 42 };
  const items = data || [];
  const count = items.length;
  const win = clampWindow(count, window);
  const shown = items.slice(win.start, win.end);
  const errorCount = items.filter((item) => item.error).length;
  const cellWidth = (area.right - area.left) / Math.max(1, shown.length);
  const cellHeight = Math.max(16, Math.min(34, (area.bottom - area.top) * 0.32));
  const y = area.top + (area.bottom - area.top - cellHeight) / 2;

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(`判决错误 ${errorCount} / ${count} bit`, area.left, area.top - 16);
  ctx.fillText(`窗口 ${win.start + 1}-${win.end}`, Math.max(area.left + 170, area.right - 120), area.top - 16);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(area.left, y, area.right - area.left, cellHeight);
  ctx.strokeStyle = COLORS.grid;
  ctx.strokeRect(area.left, y, area.right - area.left, cellHeight);

  shown.forEach((item, index) => {
    const x = area.left + index * cellWidth;
    ctx.fillStyle = item.error ? COLORS.red : "#dbe5ee";
    ctx.fillRect(x + Math.max(0.5, cellWidth * 0.12), y + 4, Math.max(1, cellWidth * 0.76), cellHeight - 8);
  });
  legend(ctx, area.left + 8, area.bottom + 8, [["正确", "#dbe5ee"], ["错误", COLORS.red]]);
}

function drawBitLanes(
  ctx: Ctx,
  data: BitPoint[],
  area: Area,
  options: { selection?: { start: number; end: number }; dense?: boolean } = {},
) {
  const labelWidth = 28;
  const laneGap = Math.max(5, Math.min(8, (area.bottom - area.top) * 0.08));
  const laneHeight = Math.max(11, ((area.bottom - area.top) - laneGap) / 2);
  const oneLaneY = area.top;
  const zeroLaneY = oneLaneY + laneHeight + laneGap;
  const bitLeft = area.left + labelWidth;
  const bitWidth = Math.max(1, area.right - bitLeft);
  const count = data.length;
  const cellWidth = bitWidth / Math.max(1, count);
  const markerWidth = options.dense ? Math.max(0.35, cellWidth - 0.3) : Math.max(1.5, Math.min(9, cellWidth * 0.72));

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(area.left, oneLaneY, area.right - area.left, laneHeight);
  ctx.fillRect(area.left, zeroLaneY, area.right - area.left, laneHeight);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.strokeRect(area.left, oneLaneY, area.right - area.left, laneHeight);
  ctx.strokeRect(area.left, zeroLaneY, area.right - area.left, laneHeight);
  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText("1", area.left + 10, oneLaneY + laneHeight * 0.64);
  ctx.fillText("0", area.left + 10, zeroLaneY + laneHeight * 0.64);

  for (let i = 0; i < count; i += 1) {
    const item = data[i];
    const x = bitLeft + i * cellWidth + (cellWidth - markerWidth) / 2;
    const y = item.y ? oneLaneY : zeroLaneY;
    ctx.fillStyle = item.error ? COLORS.red : item.y ? COLORS.data : "#94a3b8";
    ctx.fillRect(x, y + 3, markerWidth, Math.max(5, laneHeight - 6));
    if (item.error && !options.dense) {
      ctx.strokeStyle = COLORS.red;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x - 1, y + 2, markerWidth + 2, Math.max(5, laneHeight - 5));
    }
  }

  if (options.selection && count > 0) {
    const x = bitLeft + (options.selection.start / count) * bitWidth;
    const w = Math.max(3, ((options.selection.end - options.selection.start) / count) * bitWidth);
    ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
    ctx.fillRect(x, oneLaneY, w, zeroLaneY + laneHeight - oneLaneY);
    ctx.strokeStyle = COLORS.data;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, oneLaneY, w, zeroLaneY + laneHeight - oneLaneY);
  }
}

export function renderScrambleCompare(canvas: HTMLCanvasElement, data: Visuals["scrambleCompare"], title = "扰码/编码/交织", window?: SequenceWindow) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const statusY = height - 14;
  const area = { ...plotArea(width, height), left: 28, right: width - 22, top: 60, bottom: statusY - 20 };
  const input = data?.inputBits || [];
  const output = data?.outputBits || [];
  const count = Math.min(input.length, output.length);
  const win = clampWindow(count, window);
  const gap = 34;
  const fullHeight = Math.max(82, Math.min(116, (area.bottom - area.top - gap) * 0.46));
  const fullArea = { ...area, bottom: area.top + fullHeight };
  const zoomArea = { ...area, top: fullArea.bottom + gap };

  drawScrambleWindow(ctx, input.slice(0, count), output.slice(0, count), fullArea, "完整序列", { selection: win, dense: true });
  drawScrambleWindow(ctx, input.slice(win.start, win.end), output.slice(win.start, win.end), zoomArea, `短窗口 ${win.start + 1}-${win.end}`, { dense: false });
  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(data?.enabled ? `模块开启: 共 ${data?.changedCount || 0} 位发生变化/重排` : "模块关闭: 原样透明传递", area.left, statusY);
}

function drawScrambleWindow(
  ctx: Ctx,
  input: BitPoint[],
  output: BitPoint[],
  area: Area,
  label: string,
  options: { selection?: { start: number; end: number }; dense?: boolean } = {},
) {
  const count = Math.min(input.length, output.length);
  const labelY = area.top - 10;
  const ribbonGap = Math.max(6, Math.min(10, (area.bottom - area.top) * 0.08));
  const compareH = options.dense ? 9 : 12;
  const ribbonH = Math.max(20, (area.bottom - area.top - ribbonGap * 2 - compareH) / 2);
  const inputArea = { ...area, bottom: area.top + ribbonH };
  const outputArea = { ...area, top: inputArea.bottom + ribbonGap, bottom: inputArea.bottom + ribbonGap + ribbonH };
  const compareTop = outputArea.bottom + ribbonGap;

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(label, area.left, labelY);
  drawBitRibbon(ctx, input, inputArea.left, inputArea.top, inputArea.right - inputArea.left, inputArea.bottom - inputArea.top, "输入", options);
  drawBitRibbon(ctx, output, outputArea.left, outputArea.top, outputArea.right - outputArea.left, outputArea.bottom - outputArea.top, "输出", options);

  const bitLeft = area.left + BIT_RIBBON_LABEL_WIDTH;
  const bitWidth = Math.max(1, area.right - bitLeft);
  const cellWidth = bitWidth / Math.max(1, count);
  for (let i = 0; i < count; i += 1) {
    const changed = output[i]?.error;
    const x = bitLeft + i * cellWidth + Math.max(0.3, cellWidth * 0.12);
    ctx.fillStyle = changed ? COLORS.red : "#dbe5ee";
    ctx.fillRect(x, compareTop, Math.max(0.35, cellWidth * 0.76), compareH);
  }
  if (options.selection && count > 0) {
    const x = bitLeft + (options.selection.start / count) * bitWidth;
    const w = Math.max(3, ((options.selection.end - options.selection.start) / count) * bitWidth);
    ctx.fillStyle = "rgba(37, 99, 235, 0.1)";
    ctx.fillRect(x, area.top, w, compareTop + compareH - area.top);
    ctx.strokeStyle = COLORS.data;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, area.top, w, compareTop + compareH - area.top);
  }
}

function drawBitRibbon(
  ctx: Ctx,
  bits: BitPoint[],
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  options: { dense?: boolean } = {},
) {
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = COLORS.grid;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(label, x + 8, y + 14);

  const bitLeft = x + BIT_RIBBON_LABEL_WIDTH;
  const bitWidth = Math.max(1, width - BIT_RIBBON_LABEL_WIDTH);
  const count = Math.max(1, bits.length);
  const cellWidth = bitWidth / count;
  const markerWidth = options.dense ? Math.max(0.35, cellWidth - 0.3) : Math.max(1.5, Math.min(7, cellWidth * 0.68));
  for (let i = 0; i < bits.length; i += 1) {
    const bit = bits[i];
    const markerX = bitLeft + i * cellWidth + (cellWidth - markerWidth) / 2;
    const markerY = bit.y ? y + 8 : y + height / 2 + 4;
    const markerH = Math.max(8, height / 2 - 14);
    ctx.fillStyle = bit.error ? COLORS.red : bit.y ? COLORS.data : "#94a3b8";
    ctx.fillRect(markerX, markerY, markerWidth, markerH);
  }
}

function drawModuleBox(ctx: Ctx, x: number, y: number, width: number, height: number, enabled: boolean, changedCount: number) {
  ctx.fillStyle = enabled ? "rgba(42, 157, 101, 0.12)" : "#f8fafc";
  ctx.strokeStyle = enabled ? COLORS.green : COLORS.grid;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = enabled ? COLORS.green : COLORS.muted;
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(enabled ? "扰码 / 交织" : "模块关闭", x + width / 2, y + height / 2 - 8);
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(enabled ? `${changedCount} 位发生变化/重排` : "透明传递", x + width / 2, y + height / 2 + 14);
  ctx.textAlign = "left";
}

function drawArrow(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.setLineDash(color === COLORS.muted ? [6, 5] : []);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8, y2 - 5);
  ctx.lineTo(x2 - 8, y2 + 5);
  ctx.closePath();
  ctx.fill();
}

export function renderWave(canvas: HTMLCanvasElement, data: WavePoint[], title = "时域波形") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  drawAxes(ctx, area);
  drawLine(ctx, (data || []).map((p) => ({ x: p.x, y: p.real })), area, COLORS.data, 1.4);
  drawLine(ctx, (data || []).map((p) => ({ x: p.x, y: p.mag })), area, COLORS.green, 1.2);
  legend(ctx, area.left + 10, area.top - 14, [["实部", COLORS.data], ["幅度", COLORS.green]]);
}

export function renderOrthogonalSines(canvas: HTMLCanvasElement, cells: ResourceCell[], title = "正交正弦波") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = { ...plotArea(width, height), top: 64, bottom: height - 34 };
  drawAxes(ctx, area);

  const maxShown = 12;
  const activeBins = [...new Set((cells || [])
    .filter((cell) => cell.symbol === 0 && (cell.kind === "data" || cell.kind === "pilot" || cell.kind === "active") && cell.subcarrier !== 0)
    .map((cell) => cell.subcarrier))]
    .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  const shownBins = activeBins.slice(0, maxShown);
  const sampleCount = 220;
  const colors = [COLORS.data, COLORS.green, COLORS.pilot, COLORS.purple, COLORS.red, "#0f766e"];
  const sx = (t: number) => area.left + t * (area.right - area.left);
  const sy = (value: number) => area.bottom - ((value + 1.15) / 2.3) * (area.bottom - area.top);

  ctx.strokeStyle = "#e8eef4";
  ctx.lineWidth = 1;
  for (let i = -1; i <= 1; i += 0.5) {
    const y = sy(i);
    ctx.beginPath();
    ctx.moveTo(area.left, y);
    ctx.lineTo(area.right, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#c9d3da";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(area.left, sy(0));
  ctx.lineTo(area.right, sy(0));
  ctx.stroke();

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  const hint = activeBins.length > maxShown
    ? `当前 ${activeBins.length} 个正交子载波, 为保持可读仅显示 ${maxShown} 个`
    : `显示 ${shownBins.length} 个正交子载波的一符号周期时域波形`;
  ctx.fillText(hint, area.left, area.top - 20);
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("幅度", area.left - 30, area.top - 6);
  ctx.fillText("t / Tu", Math.max(area.left + 70, area.right - 42), area.bottom + 22);

  if (!shownBins.length) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillText("暂无可绘制的活跃子载波", area.left + 12, area.top + 28);
    return;
  }

  shownBins.forEach((bin, index) => {
    const frequency = Math.abs(bin);
    ctx.strokeStyle = colors[index % colors.length];
    ctx.globalAlpha = 0.86;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (let sample = 0; sample < sampleCount; sample += 1) {
      const t = sample / (sampleCount - 1);
      const x = sx(t);
      const y = sy(Math.sin(2 * Math.PI * frequency * t));
      if (sample === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  const legendItems = shownBins.slice(0, 6).map<[string, string]>((bin, index) => [`k=${bin}`, colors[index % colors.length]]);
  if (shownBins.length > 6) legendItems.push([`+${shownBins.length - 6}`, COLORS.muted]);
  legend(ctx, area.left + 10, area.top - 14, legendItems);
}

export function renderSpectrum(canvas: HTMLCanvasElement, data: Series, title = "频谱") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  drawAxes(ctx, area);
  drawLine(ctx, data || [], area, COLORS.purple, 1.5);
}

export function renderConstellation(canvas: HTMLCanvasElement, points: ComplexPoint[], ideal: ComplexPoint[], title = "星座图") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  drawAxes(ctx, area);
  const all = [...(points || []), ...(ideal || [])];
  const ext = Math.max(1.15, ...all.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  const sx = (x: number) => area.left + ((x + ext) / (2 * ext)) * (area.right - area.left);
  const sy = (y: number) => area.bottom - ((y + ext) / (2 * ext)) * (area.bottom - area.top);
  ctx.strokeStyle = "#c9d3da";
  ctx.beginPath();
  ctx.moveTo(sx(-ext), sy(0));
  ctx.lineTo(sx(ext), sy(0));
  ctx.moveTo(sx(0), sy(-ext));
  ctx.lineTo(sx(0), sy(ext));
  ctx.stroke();
  for (const point of ideal || []) {
    ctx.strokeStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(sx(point.x), sy(point.y), 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.72;
  for (const point of points || []) {
    ctx.fillStyle = COLORS.data;
    ctx.beginPath();
    ctx.arc(sx(point.x), sy(point.y), 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  legend(ctx, area.left + 10, area.top - 14, [["处理点", COLORS.data], ["理想点", COLORS.red]]);
}

export function renderDecisionConstellation(canvas: HTMLCanvasElement, points: DecisionPoint[], ideal: ComplexPoint[], title = "判决星座图", options: DecisionConstellationOptions = {}) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = decisionPlotArea(width, height, options);
  drawAxes(ctx, area);
  const [xmin, xmax] = robustAxisRange((points || []).map((p) => p.x), (ideal || []).map((p) => p.x));
  const [ymin, ymax] = robustAxisRange((points || []).map((p) => p.y), (ideal || []).map((p) => p.y));
  const sx = (x: number) => area.left + ((x - xmin) / (xmax - xmin)) * (area.right - area.left);
  const sy = (y: number) => area.bottom - ((y - ymin) / (ymax - ymin)) * (area.bottom - area.top);
  const clipX = (value: number) => Math.max(xmin + (xmax - xmin) * 0.012, Math.min(xmax - (xmax - xmin) * 0.012, value));
  const clipY = (value: number) => Math.max(ymin + (ymax - ymin) * 0.012, Math.min(ymax - (ymax - ymin) * 0.012, value));
  const xs = [...new Set((ideal || []).map((p) => Number(p.x.toFixed(6))))].sort((a, b) => a - b);
  const ys = [...new Set((ideal || []).map((p) => Number(p.y.toFixed(6))))].sort((a, b) => a - b);
  const showLabels = options.labels !== "none" && (ideal || []).length <= 4;

  ctx.strokeStyle = "#c9d3da";
  ctx.beginPath();
  ctx.moveTo(area.left, sy(0));
  ctx.lineTo(area.right, sy(0));
  ctx.moveTo(sx(0), area.top);
  ctx.lineTo(sx(0), area.bottom);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = "#9fb0bc";
  ctx.lineWidth = 1;
  for (let i = 0; i < xs.length - 1; i += 1) {
    const x = (xs[i] + xs[i + 1]) / 2;
    ctx.beginPath();
    ctx.moveTo(sx(x), area.top);
    ctx.lineTo(sx(x), area.bottom);
    ctx.stroke();
  }
  for (let i = 0; i < ys.length - 1; i += 1) {
    const y = (ys[i] + ys[i + 1]) / 2;
    ctx.beginPath();
    ctx.moveTo(area.left, sy(y));
    ctx.lineTo(area.right, sy(y));
    ctx.stroke();
  }
  ctx.restore();

  for (const point of ideal || []) {
    const x = sx(point.x);
    const y = sy(point.y);
    ctx.strokeStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.stroke();
    if (showLabels && point.label) {
      ctx.fillStyle = COLORS.red;
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.fillText(point.label, x + 8, y - 6);
    }
  }

  let outlierCount = 0;
  ctx.globalAlpha = 0.34;
  for (const point of (points || []).filter((item) => !item.error)) {
    const outlier = point.x < xmin || point.x > xmax || point.y < ymin || point.y > ymax;
    if (outlier) outlierCount += 1;
    const x = sx(clipX(point.x));
    const y = sy(clipY(point.y));
    ctx.fillStyle = COLORS.data;
    ctx.beginPath();
    ctx.arc(x, y, outlier ? 3 : 2.1, 0, Math.PI * 2);
    ctx.fill();
    if (outlier) drawDiamond(ctx, x, y, 6, "#9fb0bc");
  }
  ctx.globalAlpha = 1;

  for (const point of (points || []).filter((item) => item.error)) {
    const outlier = point.x < xmin || point.x > xmax || point.y < ymin || point.y > ymax;
    if (outlier) outlierCount += 1;
    const x = sx(clipX(point.x));
    const y = sy(clipY(point.y));
    ctx.strokeStyle = COLORS.red;
    ctx.fillStyle = outlier ? "rgba(217, 77, 69, 0.18)" : "rgba(217, 77, 69, 0.08)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, outlier ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4);
    ctx.lineTo(x + 4, y + 4);
    ctx.moveTo(x + 4, y - 4);
    ctx.lineTo(x - 4, y + 4);
    ctx.stroke();
    if (outlier) drawDiamond(ctx, x, y, 8, "#9fb0bc");
  }

  if (outlierCount > 0) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText(`离群点 ${outlierCount} 个已钳制到边缘`, Math.max(12, area.right - 170), Math.min(height - 8, area.bottom + 18));
  }
  legend(ctx, area.left + 10, area.top - 14, [["正确判决", COLORS.data], ["错误判决", COLORS.red], ["离群点", "#9fb0bc"]]);
}

export function renderResourceGrid(canvas: HTMLCanvasElement, cells: ResourceCell[], title = "资源栅格") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const symbols = Math.max(1, ...((cells || []).map((c) => c.symbol + 1)));
  const subs = [...new Set((cells || []).map((c) => c.subcarrier))].sort((a, b) => a - b);
  const minSub = subs[0] ?? -32;
  const maxSub = subs[subs.length - 1] ?? 31;
  const rows = maxSub - minSub + 1;
  const cellWidth = (area.right - area.left) / symbols;
  const cellHeight = (area.bottom - area.top) / rows;
  const color: Record<ResourceCell["kind"], string> = {
    data: COLORS.data,
    pilot: COLORS.pilot,
    guard: COLORS.guard,
    dc: COLORS.red,
    active: COLORS.green,
  };
  for (const cell of cells || []) {
    const x = area.left + cell.symbol * cellWidth;
    const y = area.bottom - (cell.subcarrier - minSub + 1) * cellHeight;
    ctx.fillStyle = color[cell.kind] || "#eef2f5";
    ctx.fillRect(x, y, Math.max(1, cellWidth - 1), Math.max(1, cellHeight - 1));
  }
  ctx.strokeStyle = COLORS.grid;
  ctx.strokeRect(area.left, area.top, area.right - area.left, area.bottom - area.top);
  legend(ctx, area.left + 8, area.top - 14, [["数据", COLORS.data], ["导频", COLORS.pilot], ["DC", COLORS.red], ["保护", COLORS.guard]]);
}

export function renderSerialParallel(canvas: HTMLCanvasElement, symbols: ComplexPoint[], cells: ResourceCell[], title = "串并转换", metrics?: Partial<Metrics>, window?: SequenceWindow) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const symbolCount = Math.max(1, ...((cells || []).map((c) => c.symbol + 1)));
  const dataPerSymbol = Math.max(1, Math.round((cells || []).filter((c) => c.kind === "data").length / symbolCount));
  const bitsPerQamSymbol = Math.max(1, Math.round((metrics?.bitCount || 0) / Math.max(1, symbols.length)));
  const win = window ? clampWindow(symbols.length, window) : undefined;
  const shownRows = symbolCount;
  const shownCols = dataPerSymbol;
  const streamY = area.top + 34;
  const streamH = 24;
  const streamCount = symbols.length;
  const streamCellW = (area.right - area.left) / Math.max(1, streamCount);
  const zoomH = 34;
  const zoomTop = win ? area.bottom - zoomH : area.bottom;

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(`串行 QAM 符号流: ${streamCount} 个`, area.left, area.top + 12);
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText(`固定资源帧: QAM 符号数固定, 每符号 ${bitsPerQamSymbol} bit, 总 bit=${metrics?.bitCount ?? streamCount * bitsPerQamSymbol}`, Math.max(area.left + 250, area.right - 430), area.top + 12);
  for (let i = 0; i < streamCount; i += 1) {
    const point = symbols[i];
    ctx.fillStyle = colorForComplex(point);
    ctx.fillRect(area.left + i * streamCellW + 0.5, streamY, Math.max(0.35, streamCellW - 0.8), streamH);
  }
  if (win) {
    drawSequenceSelection(ctx, area.left, streamY, area.right - area.left, streamH, streamCount, win);
  }

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1.4;
  const arrowY = streamY + streamH + 28;
  ctx.beginPath();
  ctx.moveTo(area.left + 60, arrowY);
  ctx.lineTo(area.right - 60, arrowY);
  ctx.lineTo(area.right - 72, arrowY - 7);
  ctx.moveTo(area.right - 60, arrowY);
  ctx.lineTo(area.right - 72, arrowY + 7);
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText("按每个 OFDM 符号的数据子载波数切块", area.left + 76, arrowY - 10);

  const gridTop = arrowY + 30;
  const gridH = Math.max(28, zoomTop - gridTop - 34);
  const rowH = gridH / shownRows;
  const colW = (area.right - area.left - 78) / shownCols;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(`并行块: ${symbolCount} 个 OFDM 符号, 每块 ${dataPerSymbol} 个数据 QAM 符号`, area.left, gridTop - 10);

  for (let row = 0; row < shownRows; row += 1) {
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`符号 ${row + 1}`, area.left, gridTop + row * rowH + rowH * 0.62);
    for (let col = 0; col < shownCols; col += 1) {
      const idx = row * dataPerSymbol + col;
      const point = symbols[idx];
      const x = area.left + 78 + col * colW;
      const y = gridTop + row * rowH + 4;
      ctx.fillStyle = point ? colorForComplex(point) : "#eef2f7";
      ctx.fillRect(x, y, Math.max(0.35, colW - 0.8), Math.max(3, rowH - 6));
    }
  }

  if (win) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText(`短窗口 QAM 符号 ${win.start + 1}-${win.end}`, area.left, zoomTop - 10);
    const zoomSymbols = symbols.slice(win.start, win.end);
    const zoomCellW = (area.right - area.left) / Math.max(1, zoomSymbols.length);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(area.left, zoomTop, area.right - area.left, zoomH);
    ctx.strokeStyle = COLORS.grid;
    ctx.strokeRect(area.left, zoomTop, area.right - area.left, zoomH);
    for (let i = 0; i < zoomSymbols.length; i += 1) {
      ctx.fillStyle = colorForComplex(zoomSymbols[i]);
      ctx.fillRect(area.left + i * zoomCellW + 0.5, zoomTop + 5, Math.max(1.5, zoomCellW - 1), zoomH - 10);
    }
  }
}

export function renderParallelSerial(canvas: HTMLCanvasElement, symbols: ComplexPoint[], cells: ResourceCell[], title = "并串转换", metrics?: Partial<Metrics>) {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const symbolCount = Math.max(1, ...((cells || []).map((c) => c.symbol + 1)));
  const dataPerSymbol = Math.max(1, Math.round((cells || []).filter((c) => c.kind === "data").length / symbolCount));
  const bitsPerQamSymbol = Math.max(1, Math.round((metrics?.bitCount || 0) / Math.max(1, symbols.length)));
  const gridTop = area.top + 34;
  const gridH = Math.max(74, (area.bottom - area.top) * 0.5);
  const rowH = gridH / symbolCount;
  const colW = (area.right - area.left - 86) / dataPerSymbol;
  const arrowY = gridTop + gridH + 30;
  const streamY = Math.min(area.bottom - 26, arrowY + 26);
  const streamH = 24;
  const streamCount = symbols.length;
  const streamCellW = (area.right - area.left) / Math.max(1, streamCount);

  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(`均衡后并行数据: ${symbolCount} 个 OFDM 符号, 每块 ${dataPerSymbol} 个数据 QAM 符号`, area.left, area.top + 12);
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText(`输出串行流: ${streamCount} 个符号, 每符号 ${bitsPerQamSymbol} bit`, Math.max(area.left + 330, area.right - 330), area.top + 12);

  for (let row = 0; row < symbolCount; row += 1) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText(`符号 ${row + 1}`, area.left, gridTop + row * rowH + rowH * 0.62);
    for (let col = 0; col < dataPerSymbol; col += 1) {
      const idx = row * dataPerSymbol + col;
      const point = symbols[idx];
      const x = area.left + 86 + col * colW;
      const y = gridTop + row * rowH + 4;
      ctx.fillStyle = point ? colorForComplex(point) : "#eef2f7";
      ctx.fillRect(x, y, Math.max(0.35, colW - 0.8), Math.max(3, rowH - 6));
    }
  }

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(area.left + 60, arrowY);
  ctx.lineTo(area.right - 60, arrowY);
  ctx.lineTo(area.right - 72, arrowY - 7);
  ctx.moveTo(area.right - 60, arrowY);
  ctx.lineTo(area.right - 72, arrowY + 7);
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText("按 OFDM 符号顺序读出数据子载波", area.left + 76, arrowY - 10);

  ctx.fillStyle = COLORS.muted;
  ctx.fillText("串行 QAM 符号流", area.left, streamY - 10);
  for (let i = 0; i < streamCount; i += 1) {
    ctx.fillStyle = colorForComplex(symbols[i]);
    ctx.fillRect(area.left + i * streamCellW + 0.5, streamY, Math.max(0.35, streamCellW - 0.8), streamH);
  }
}

function drawSequenceSelection(ctx: Ctx, x: number, y: number, width: number, height: number, total: number, window: { start: number; end: number }) {
  if (total <= 0) return;
  const sx = x + (window.start / total) * width;
  const sw = Math.max(3, ((window.end - window.start) / total) * width);
  ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
  ctx.fillRect(sx, y, sw, height);
  ctx.strokeStyle = COLORS.data;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx, y, sw, height);
}

export function renderResourceGridStage(canvas: HTMLCanvasElement, cells: ResourceCell[], stage: "allocation" | "pilots", title = "资源栅格") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const symbols = Math.max(1, ...((cells || []).map((c) => c.symbol + 1)));
  const subs = [...new Set((cells || []).map((c) => c.subcarrier))].sort((a, b) => a - b);
  const minSub = subs[0] ?? -32;
  const maxSub = subs[subs.length - 1] ?? 31;
  const rows = maxSub - minSub + 1;
  const cellWidth = (area.right - area.left) / symbols;
  const cellHeight = (area.bottom - area.top) / rows;
  const color = {
    data: COLORS.data,
    pilot: stage === "pilots" ? COLORS.pilot : COLORS.reserved,
    guard: COLORS.guard,
    dc: COLORS.red,
    active: COLORS.green,
  };

  for (const cell of cells || []) {
    const x = area.left + cell.symbol * cellWidth;
    const y = area.bottom - (cell.subcarrier - minSub + 1) * cellHeight;
    ctx.fillStyle = color[cell.kind] || "#eef2f5";
    ctx.fillRect(x, y, Math.max(1, cellWidth - 1), Math.max(1, cellHeight - 1));
  }

  ctx.strokeStyle = COLORS.grid;
  ctx.strokeRect(area.left, area.top, area.right - area.left, area.bottom - area.top);
  if (stage === "pilots") {
    legend(ctx, area.left + 8, area.top - 14, [["数据", COLORS.data], ["新插入导频", COLORS.pilot], ["DC", COLORS.red], ["保护", COLORS.guard]]);
  } else {
    legend(ctx, area.left + 8, area.top - 14, [["数据子载波", COLORS.data], ["导频预留", COLORS.reserved], ["DC", COLORS.red], ["保护", COLORS.guard]]);
  }
}

export function renderChannel(canvas: HTMLCanvasElement, data: Visuals["channelFrequency"], impulse: WavePoint[], title = "信道响应") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  drawAxes(ctx, area);
  const trueResponse = (data || []).map((p) => ({ x: p.x, y: p.true }));
  const estimatedResponse = (data || []).map((p) => ({ x: p.x, y: p.estimated }));
  const responsePoints = [...trueResponse, ...estimatedResponse];
  if (responsePoints.length) {
    const [xmin, xmax] = range(responsePoints.map((p) => p.x));
    const [ymin, ymax] = range(responsePoints.map((p) => p.y));
    const mapper = {
      sx: (x: number) => area.left + ((x - xmin) / (xmax - xmin)) * (area.right - area.left),
      sy: (y: number) => area.bottom - ((y - ymin) / (ymax - ymin)) * (area.bottom - area.top),
    };
    drawMappedLine(ctx, trueResponse, mapper, COLORS.data, 1.7);
    drawMappedLine(ctx, estimatedResponse, mapper, COLORS.pilot, 1.5);
  }
  legend(ctx, area.left + 10, area.top - 14, [["真实 H(f)", COLORS.data], ["估计 H(f)", COLORS.pilot]]);
  if (impulse?.length) {
    ctx.fillStyle = COLORS.green;
    const maxMag = Math.max(...impulse.map((p) => p.mag), 1e-9);
    impulse.forEach((tap, i) => {
      const x = area.right - 78 + i * 16;
      const h = (tap.mag / maxMag) * 42;
      ctx.fillRect(x, area.bottom - h, 8, h);
    });
    ctx.fillStyle = COLORS.muted;
    ctx.fillText("h[n]", area.right - 78, area.bottom - 48);
  }
}

export function renderBER(canvas: HTMLCanvasElement, curve: Visuals["berCurve"], metrics: Partial<Metrics>, title = "BER / EVM") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const compact = height < 240;
  const area = compact
    ? { left: 44, right: width - 22, top: 50, bottom: height - 32 }
    : { ...plotArea(width, height), left: 54, right: width - 46 };
  const points = curve || [];
  const berPoints = points.map((p) => ({ x: p.snr, y: Math.log10(Math.max(p.ber, 1e-5)) }));
  const evmPoints = points.map((p) => ({ x: p.snr, y: (p.evm || 0) * 100 }));

  drawDualAxes(ctx, area);
  drawScaledLine(ctx, berPoints, area, COLORS.red, 1.9);
  drawScaledLine(ctx, evmPoints, area, COLORS.green, 1.9);
  if (!compact) {
    drawPointMarkers(ctx, berPoints, area, COLORS.red);
    drawPointMarkers(ctx, evmPoints, area, COLORS.green);
  }

  if (!compact) {
    ctx.fillStyle = COLORS.red;
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.fillText("log10(BER)", area.left - 38, area.top - 10);
    ctx.fillStyle = COLORS.green;
    ctx.textAlign = "right";
    ctx.fillText("EVM %", area.right + 38, area.top - 10);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = COLORS.ink;
  ctx.font = compact ? "700 15px system-ui, sans-serif" : "700 20px system-ui, sans-serif";
  ctx.fillText(`BER ${formatMetric(metrics.ber)}`, area.left + 10, area.top + (compact ? 24 : 50));
  ctx.font = compact ? "600 12px system-ui, sans-serif" : "600 15px system-ui, sans-serif";
  ctx.fillStyle = COLORS.green;
  ctx.fillText(`EVM ${((metrics.evm || 0) * 100).toFixed(1)}%`, area.left + 10, area.top + (compact ? 42 : 76));
  legend(ctx, compact ? area.right - 142 : area.left + 12, compact ? area.top + 8 : area.top + 100, [["BER", COLORS.red], ["EVM", COLORS.green]]);
  if (!compact) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("红线为 log10(BER), 绿线为 EVM%, 两者越低越好", area.left + 12, area.bottom - 8);
  }
}

function drawDualAxes(ctx: Ctx, area: Area) {
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(area.left, area.top);
  ctx.lineTo(area.left, area.bottom);
  ctx.lineTo(area.right, area.bottom);
  ctx.lineTo(area.right, area.top);
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.font = "11px system-ui, sans-serif";
  if (area.bottom - area.top > 140) {
    ctx.fillText("SNR dB", area.right - 46, area.bottom + 18);
  }
}

function drawScaledLine(ctx: Ctx, points: Series, area: Area, color: string, width = 1.7) {
  if (points.length < 2) return;
  const { sx, sy } = scaledMapper(points, area);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = sx(p.x);
    const y = sy(p.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function drawPointMarkers(ctx: Ctx, points: Series, area: Area, color: string) {
  if (!points.length) return;
  const { sx, sy } = scaledMapper(points, area);
  ctx.fillStyle = color;
  points.forEach((p) => {
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), 2.6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function scaledMapper(points: Series, area: Area) {
  const [xmin, xmax] = range(points.map((p) => p.x));
  const [ymin, ymax] = range(points.map((p) => p.y));
  return {
    sx: (x: number) => area.left + ((x - xmin) / (xmax - xmin)) * (area.right - area.left),
    sy: (y: number) => area.bottom - ((y - ymin) / (ymax - ymin)) * (area.bottom - area.top),
  };
}

export function renderCpCompare(canvas: HTMLCanvasElement, data: Visuals["cpCompare"], title = "CP 前后对比") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const cpLength = Math.max(0, data?.cpLength || 0);
  const withCp = (data?.with || []).map((p) => ({ x: p.x, y: p.real }));
  const withoutCp = (data?.without || []).map((p) => ({ x: p.x + cpLength, y: p.real }));
  const allPoints = [...withCp, ...withoutCp];
  if (!allPoints.length) return;

  const symbolLength = data?.without?.length || Math.max(0, withCp.length - cpLength);
  const [xmin, xmax] = range(allPoints.map((p) => p.x), [0, Math.max(1, withCp.length - 1)]);
  const [ymin, ymax] = range(allPoints.map((p) => p.y));
  const mapper = {
    sx: (x: number) => area.left + ((x - xmin) / (xmax - xmin)) * (area.right - area.left),
    sy: (y: number) => area.bottom - ((y - ymin) / (ymax - ymin)) * (area.bottom - area.top),
  };

  if (cpLength > 0) {
    const cpRight = mapper.sx(cpLength);
    const tailLeft = mapper.sx(symbolLength);
    const tailRight = mapper.sx(symbolLength + cpLength);
    ctx.fillStyle = "rgba(242, 169, 0, 0.16)";
    ctx.fillRect(area.left, area.top, Math.max(0, cpRight - area.left), area.bottom - area.top);
    ctx.fillStyle = "rgba(47, 128, 237, 0.10)";
    ctx.fillRect(tailLeft, area.top, Math.max(0, tailRight - tailLeft), area.bottom - area.top);

    ctx.fillStyle = COLORS.pilot;
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText(`CP ${cpLength} 点`, area.left + 10, area.top - 6);
    ctx.fillStyle = COLORS.data;
    ctx.fillText("原符号尾部", Math.min(tailLeft + 8, area.right - 78), area.top - 6);

    ctx.strokeStyle = "rgba(242, 169, 0, 0.55)";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(cpRight, area.top);
    ctx.lineTo(cpRight, area.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mapper.sx(cpLength / 2), area.top + 14);
    ctx.lineTo(mapper.sx(symbolLength + cpLength / 2), area.top + 14);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawAxes(ctx, area);
  drawMappedLine(ctx, withCp, mapper, COLORS.pilot, 1.5);
  drawMappedLine(ctx, withoutCp, mapper, COLORS.data, 1.2);
  legend(ctx, area.left + 118, area.top - 14, [["带 CP", COLORS.pilot], ["原符号", COLORS.data]]);
}

export function renderRemoveCp(canvas: HTMLCanvasElement, data: Visuals["cpCompare"], title = "去 CP") {
  const { ctx, width, height } = setup(canvas);
  frame(ctx, width, height, title);
  const area = plotArea(width, height);
  const cpLength = data?.cpLength || 0;
  const withCp = data?.with || [];
  if (!withCp.length) return;
  const values = withCp.map((p) => p.real);
  const [ymin, ymax] = range(values);
  const sx = (x: number) => area.left + (x / Math.max(1, withCp.length - 1)) * (area.right - area.left);
  const sy = (y: number) => area.bottom - ((y - ymin) / (ymax - ymin)) * (area.bottom - area.top);
  const cpRight = sx(Math.max(0, cpLength));

  ctx.fillStyle = "rgba(242, 169, 0, 0.18)";
  ctx.fillRect(area.left, area.top, Math.max(0, cpRight - area.left), area.bottom - area.top);
  ctx.fillStyle = "rgba(47, 128, 237, 0.08)";
  ctx.fillRect(cpRight, area.top, area.right - cpRight, area.bottom - area.top);
  drawAxes(ctx, area);

  ctx.strokeStyle = COLORS.data;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  withCp.forEach((p, i) => {
    const x = sx(i);
    const y = sy(p.real);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.strokeStyle = COLORS.pilot;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(cpRight, area.top);
  ctx.lineTo(cpRight, area.bottom);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = COLORS.pilot;
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText(`丢弃 CP: ${cpLength} 点`, area.left + 10, area.top - 6);
  ctx.fillStyle = COLORS.data;
  ctx.fillText("保留 N 点 FFT 窗", cpRight + 10, area.top - 6);
  legend(ctx, area.left + 8, area.bottom + 10, [["被去掉的 CP", COLORS.pilot], ["送入 FFT 的符号", COLORS.data]]);
}

function colorForComplex(point?: ComplexPoint) {
  if (!point) return "#eef2f7";
  const angle = Math.atan2(point.y, point.x);
  const hue = Math.round(((angle + Math.PI) / (2 * Math.PI)) * 220 + 190) % 360;
  return `hsl(${hue} 78% 56%)`;
}

function formatMetric(value = 0) {
  if (value === 0) return "0";
  if (value < 0.001) return value.toExponential(2);
  return value.toFixed(4);
}
