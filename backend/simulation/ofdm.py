from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Tuple

import numpy as np

from backend.config.defaults import DEFAULT_PARAMS
from backend.simulation.channel import apply_channel, frequency_response
from backend.simulation.qam import bits_per_symbol, demodulate, ideal_constellation_points, modulate
from backend.simulation.steps import PIPELINE_STEPS
from backend.utils.serialization import complex_points, complex_wave, db_series, real_series


SOURCE_BIT_POOL = 240 * 24 * 6


@dataclass
class CarrierPlan:
    active_bins: np.ndarray
    data_bins: np.ndarray
    pilot_bins: np.ndarray
    dc_bin: int


def normalized_params(params: Dict) -> Dict:
    merged = {**DEFAULT_PARAMS, **(params or {})}
    merged["fft_size"] = int(merged["fft_size"])
    merged["active_subcarriers"] = int(min(max(merged["active_subcarriers"], 4), merged["fft_size"] - 2))
    merged["cp_length"] = int(min(max(merged["cp_length"], 0), merged["fft_size"] // 2))
    merged["symbol_count"] = int(min(max(merged["symbol_count"], 1), 24))
    merged["snr_db"] = float(merged["snr_db"])
    merged["cfo"] = float(merged.get("cfo", 0.0))
    return merged


def carrier_plan(fft_size: int, active_count: int, pilots_enabled: bool) -> CarrierPlan:
    dc = fft_size // 2
    half = active_count // 2
    centered = np.arange(dc - half, dc + half + 1 + (active_count % 2))
    active = centered[centered != dc][:active_count]
    pilot_stride = max(4, len(active) // 8)
    pilot = active[::pilot_stride] if pilots_enabled else np.array([], dtype=int)
    if pilots_enabled and len(pilot) < 2 and len(active) > 8:
        pilot = active[:: max(1, len(active) // 4)]
    data = np.array([idx for idx in active if idx not in set(pilot)], dtype=int)
    return CarrierPlan(active, data, pilot.astype(int), dc)


def _scramble(bits: np.ndarray, enabled: bool) -> Tuple[np.ndarray, np.ndarray]:
    if not enabled:
        return bits.copy(), np.zeros_like(bits)
    pattern = ((np.arange(len(bits)) * 7 + 3) % 11 > 5).astype(np.int8)
    return np.bitwise_xor(bits, pattern), pattern


def _interleave(bits: np.ndarray, enabled: bool) -> Tuple[np.ndarray, np.ndarray]:
    if not enabled or len(bits) == 0:
        return bits.copy(), np.arange(len(bits))
    rows = 8
    pad = (-len(bits)) % rows
    padded = np.pad(bits, (0, pad))
    matrix = padded.reshape(rows, -1)
    permuted = matrix.T.reshape(-1)[: len(bits)]
    return permuted.astype(np.int8), np.arange(len(bits))


def _deinterleave(bits: np.ndarray, enabled: bool, length: int) -> np.ndarray:
    if not enabled or len(bits) == 0:
        return bits[:length]
    rows = 8
    pad = (-length) % rows
    cols = (length + pad) // rows
    padded = np.pad(bits[:length], (0, pad))
    matrix = padded.reshape(cols, rows).T
    return matrix.reshape(-1)[:length].astype(np.int8)


def _pilot_values(count: int, symbol_index: int) -> np.ndarray:
    signs = np.where((np.arange(count) + symbol_index) % 2 == 0, 1.0, -1.0)
    return signs.astype(np.complex128)


def _estimate_channel(
    rx_grid: np.ndarray,
    tx_grid: np.ndarray,
    plan: CarrierPlan,
    true_h: np.ndarray,
    params: Dict,
) -> np.ndarray:
    fft_size = params["fft_size"]
    true_response = np.fft.fftshift(frequency_response(true_h, fft_size))
    if not params["channel_estimation_enabled"]:
        return np.ones_like(rx_grid, dtype=np.complex128)
    if len(plan.pilot_bins) == 0 or not params["pilots_enabled"]:
        estimated = np.tile(true_response.reshape(-1, 1), (1, rx_grid.shape[1]))
        return estimated

    estimated = np.ones_like(rx_grid, dtype=np.complex128)
    x_axis = np.arange(fft_size)
    for sym in range(rx_grid.shape[1]):
        pilot_x = plan.pilot_bins
        pilot_h = rx_grid[pilot_x, sym] / np.where(np.abs(tx_grid[pilot_x, sym]) < 1e-9, 1, tx_grid[pilot_x, sym])
        real = np.interp(x_axis, pilot_x, pilot_h.real, left=pilot_h.real[0], right=pilot_h.real[-1])
        imag = np.interp(x_axis, pilot_x, pilot_h.imag, left=pilot_h.imag[0], right=pilot_h.imag[-1])
        estimated[:, sym] = real + 1j * imag
    return estimated


def _equalize(rx_grid: np.ndarray, h_est: np.ndarray, noise_power: float, method: str) -> np.ndarray:
    if method == "none":
        return rx_grid.copy()
    if method == "MMSE":
        return np.conj(h_est) * rx_grid / (np.abs(h_est) ** 2 + max(noise_power, 1e-9))
    return rx_grid / np.where(np.abs(h_est) < 1e-9, 1, h_est)


def _resource_cells(plan: CarrierPlan, symbol_count: int, fft_size: int) -> List[dict]:
    pilot_set = set(int(v) for v in plan.pilot_bins)
    data_set = set(int(v) for v in plan.data_bins)
    active_set = set(int(v) for v in plan.active_bins)
    cells = []
    for sym in range(symbol_count):
        for sub in range(fft_size):
            if sub == plan.dc_bin:
                kind = "dc"
            elif sub in pilot_set:
                kind = "pilot"
            elif sub in data_set:
                kind = "data"
            elif sub in active_set:
                kind = "active"
            else:
                kind = "guard"
            cells.append({"symbol": sym, "subcarrier": sub - plan.dc_bin, "kind": kind})
    return cells


def _snapshot(step_id: str, input_label: str, output_label: str, focus: str, extra: Dict | None = None) -> Dict:
    step = next(item for item in PIPELINE_STEPS if item["id"] == step_id)
    return {
        "id": step_id,
        "title": step["title"],
        "group": step["group"],
        "plain": step["plain"],
        "engineering": step["engineering"],
        "formula": step["formula"],
        "impact": step["impact"],
        "input": input_label,
        "output": output_label,
        "focus": focus,
        "extra": extra or {},
    }


def _bit_points(bits: np.ndarray, reference: np.ndarray | None = None) -> List[dict]:
    return [
        {
            "x": int(i),
            "y": int(v),
            "error": bool(reference is not None and i < len(reference) and int(v) != int(reference[i])),
        }
        for i, v in enumerate(bits)
    ]


def run_ofdm(params: Dict | None = None) -> Dict:
    params = normalized_params(params or {})
    rng = np.random.default_rng(int(params.get("seed", 7)))
    m = bits_per_symbol(params["modulation"])
    plan = carrier_plan(params["fft_size"], params["active_subcarriers"], params["pilots_enabled"])
    data_slots = len(plan.data_bins) * params["symbol_count"]
    bit_count = data_slots * m

    source_bits = rng.integers(0, 2, max(SOURCE_BIT_POOL, bit_count), dtype=np.int8)
    tx_bits = source_bits[:bit_count]
    scrambled, scramble_pattern = _scramble(tx_bits, params["coding_interleaving_enabled"])
    interleaved, _ = _interleave(scrambled, params["coding_interleaving_enabled"])
    mapped = modulate(interleaved, params["modulation"])

    tx_grid = np.zeros((params["fft_size"], params["symbol_count"]), dtype=np.complex128)
    cursor = 0
    for sym in range(params["symbol_count"]):
        count = len(plan.data_bins)
        tx_grid[plan.data_bins, sym] = mapped[cursor : cursor + count]
        cursor += count
        if len(plan.pilot_bins):
            tx_grid[plan.pilot_bins, sym] = _pilot_values(len(plan.pilot_bins), sym)

    ifft_in = np.fft.ifftshift(tx_grid, axes=0)
    time_symbols = np.fft.ifft(ifft_in, axis=0) * np.sqrt(params["fft_size"])
    cp = params["cp_length"]
    with_cp = np.vstack([time_symbols[-cp:, :], time_symbols]) if cp else time_symbols.copy()
    tx_waveform = with_cp.T.reshape(-1)

    rx_waveform, h, noise_power = apply_channel(
        tx_waveform,
        params["channel_type"],
        params["snr_db"],
        params["fft_size"],
        params["cfo"],
        params["sync_error_enabled"],
        rng,
    )

    symbol_len = params["fft_size"] + cp
    usable = rx_waveform[: symbol_len * params["symbol_count"]]
    if len(usable) < symbol_len * params["symbol_count"]:
        usable = np.pad(usable, (0, symbol_len * params["symbol_count"] - len(usable)))
    rx_blocks = usable.reshape(params["symbol_count"], symbol_len).T
    no_cp = rx_blocks[cp : cp + params["fft_size"], :] if cp else rx_blocks[: params["fft_size"], :]
    fft_out = np.fft.fftshift(np.fft.fft(no_cp / np.sqrt(params["fft_size"]), axis=0), axes=0)

    h_true = frequency_response(h, params["fft_size"])
    h_est = _estimate_channel(fft_out, tx_grid, plan, h, params)
    equalized_grid = _equalize(fft_out, h_est, noise_power, params["equalizer"])
    rx_symbols = equalized_grid[plan.data_bins, :].T.reshape(-1)
    rx_interleaved = demodulate(rx_symbols, params["modulation"])[: len(interleaved)]
    rx_scrambled = _deinterleave(rx_interleaved, params["coding_interleaving_enabled"], len(scrambled))
    rx_bits = np.bitwise_xor(rx_scrambled, scramble_pattern) if params["coding_interleaving_enabled"] else rx_scrambled
    rx_bits = rx_bits[: len(tx_bits)]

    errors = int(np.sum(tx_bits != rx_bits))
    ber = float(errors / max(1, len(tx_bits)))
    tx_symbols_data = tx_grid[plan.data_bins, :].T.reshape(-1)
    evm = float(np.sqrt(np.mean(np.abs(rx_symbols - tx_symbols_data) ** 2)) / max(np.sqrt(np.mean(np.abs(tx_symbols_data) ** 2)), 1e-9))
    decision_symbol_count = min(len(rx_symbols), len(rx_interleaved) // m, len(interleaved) // m)
    decision_symbols = []
    for idx in range(decision_symbol_count):
        start = idx * m
        end = start + m
        decision_bits = rx_interleaved[start:end]
        reference_bits = interleaved[start:end]
        decision_label = "".join(str(int(v)) for v in decision_bits)
        reference_label = "".join(str(int(v)) for v in reference_bits)
        symbol = rx_symbols[idx]
        decision_symbols.append({
            "x": float(np.real(symbol)),
            "y": float(np.imag(symbol)),
            "label": decision_label,
            "referenceLabel": reference_label,
            "error": bool(decision_label != reference_label),
        })

    tx_spectrum = np.fft.fftshift(np.fft.fft(tx_waveform, n=512))
    rx_spectrum = np.fft.fftshift(np.fft.fft(rx_waveform, n=512))
    channel_db = 20 * np.log10(np.maximum(np.abs(np.fft.fftshift(h_true)), 1e-9))
    est_db = 20 * np.log10(np.maximum(np.abs(h_est[:, 0]), 1e-9))

    visuals = {
        "sourceBits": _bit_points(source_bits),
        "bits": _bit_points(tx_bits),
        "txBits": _bit_points(interleaved),
        "demodBits": _bit_points(rx_interleaved, interleaved),
        "decisionSymbols": decision_symbols,
        "rxBits": [{"x": int(i), "y": int(v), "error": bool(tx_bits[i] != rx_bits[i])} for i, v in enumerate(rx_bits)],
        "scrambleCompare": {
            "enabled": bool(params["coding_interleaving_enabled"]),
            "inputBits": _bit_points(tx_bits),
            "outputBits": _bit_points(interleaved, tx_bits),
            "changedCount": int(np.sum(tx_bits[: len(interleaved)] != interleaved[: len(tx_bits)])),
        },
        "idealConstellation": ideal_constellation_points(params["modulation"]),
        "mappedConstellation": complex_points(mapped),
        "preEqualizationConstellation": complex_points(fft_out[plan.data_bins, :].T.reshape(-1)),
        "postEqualizationConstellation": complex_points(rx_symbols),
        "resourceGrid": _resource_cells(plan, params["symbol_count"], params["fft_size"]),
        "ifftFrequency": complex_points(tx_grid[:, 0], params["fft_size"]),
        "ifftTime": complex_wave(time_symbols[:, 0], params["fft_size"]),
        "cpCompare": {
            "without": complex_wave(time_symbols[:, 0], params["fft_size"]),
            "with": complex_wave(with_cp[:, 0], params["fft_size"] + cp),
            "cpLength": cp,
        },
        "txWaveform": complex_wave(tx_waveform),
        "rxWaveform": complex_wave(rx_waveform),
        "txSpectrum": db_series(tx_spectrum),
        "rxSpectrum": db_series(rx_spectrum),
        "channelImpulse": complex_wave(h, 64),
        "channelFrequency": [{"x": int(i - params["fft_size"] // 2), "true": float(v), "estimated": float(est_db[i])} for i, v in enumerate(channel_db)],
        "fftBins": complex_points(fft_out[:, 0], params["fft_size"]),
        "equalizedBins": complex_points(equalized_grid[:, 0], params["fft_size"]),
        "berCurve": [],
    }

    snapshots = [
        _snapshot("source", "固定用户 payload", f"本帧取前 {len(tx_bits)} bit 进入 OFDM", "bits"),
        _snapshot("scramble", "原始比特", "扰码/交织后的比特流", "bits", {"enabled": params["coding_interleaving_enabled"]}),
        _snapshot("qam", f"{m} bit 一组", f"{len(mapped)} 个 {params['modulation']} 复符号", "constellation"),
        _snapshot("serial_parallel", "串行 QAM 符号", f"{params['symbol_count']} 个 OFDM 符号块", "resource"),
        _snapshot("resource_grid", "并行符号", f"{params['fft_size']} x {params['symbol_count']} 资源栅格", "resource"),
        _snapshot("pilots", "数据子载波", f"{len(plan.pilot_bins)} 个导频/符号", "resource", {"enabled": params["pilots_enabled"]}),
        _snapshot("ifft", "频域资源栅格", "N 点时域 OFDM 符号", "time"),
        _snapshot("cp", "IFFT 输出", f"添加 {cp} 点循环前缀", "cp"),
        _snapshot("tx_waveform", "带 CP 的符号", f"{len(tx_waveform)} 点发射波形", "waveform"),
        _snapshot("channel", "发射波形", f"{params['channel_type']} 信道输出", "channel"),
        _snapshot("sync", "接收波形", "帧边界对齐后的符号块", "waveform"),
        _snapshot("remove_cp", "带 CP 接收块", "去 CP 后 N 点 FFT 窗", "time"),
        _snapshot("fft", "时域采样", "接收频域子载波", "frequency"),
        _snapshot("channel_estimation", "导频接收值", "估计信道频响", "channel"),
        _snapshot("equalize", "FFT 后子载波", "均衡后的子载波符号", "equalized"),
        _snapshot("parallel_serial", "均衡后资源格", f"{len(rx_symbols)} 个串行 QAM 符号", "resource"),
        _snapshot("demod", "串行 QAM 符号", "判决得到 bit group", "constellation"),
        _snapshot("recover", "判决比特", f"{len(rx_bits)} 个恢复比特", "bits"),
        _snapshot("metrics", "发送/接收比特", f"BER={ber:.3g}, EVM={evm*100:.1f}%", "metrics"),
    ]

    return {
        "params": params,
        "steps": PIPELINE_STEPS,
        "snapshots": snapshots,
        "visuals": visuals,
        "metrics": {
            "ber": ber,
            "errors": errors,
            "bitCount": int(len(tx_bits)),
            "sourceBitCount": int(len(source_bits)),
            "evm": evm,
            "snrDb": params["snr_db"],
            "dataSubcarriers": int(len(plan.data_bins)),
            "pilotSubcarriers": int(len(plan.pilot_bins)),
            "throughputBitsPerFrame": int(len(tx_bits)),
        },
    }


def run_snr_sweep(params: Dict | None = None, points: List[float] | None = None) -> List[Dict]:
    points = points or [0, 4, 8, 12, 16, 20, 24, 28, 32]
    base = normalized_params(params or {})
    curve = []
    for snr in points:
        result = run_ofdm({**base, "snr_db": snr, "seed": int(base.get("seed", 7)) + int(snr * 10)})
        curve.append({"snr": float(snr), "ber": result["metrics"]["ber"], "evm": result["metrics"]["evm"]})
    return curve
