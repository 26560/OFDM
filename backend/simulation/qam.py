import math
from typing import Dict, List, Tuple

import numpy as np


def bits_per_symbol(modulation: str) -> int:
    return {"BPSK": 1, "QPSK": 2, "16QAM": 4, "64QAM": 6}[modulation]


def _gray_bits(index: int, width: int) -> Tuple[int, ...]:
    gray = index ^ (index >> 1)
    return tuple((gray >> shift) & 1 for shift in range(width - 1, -1, -1))


def _square_qam_constellation(order: int) -> Dict[Tuple[int, ...], complex]:
    side = int(math.sqrt(order))
    axis_bits = int(math.log2(side))
    levels = np.arange(-(side - 1), side, 2)
    mapping: Dict[Tuple[int, ...], complex] = {}
    for i in range(side):
        for q in range(side):
            bits = _gray_bits(i, axis_bits) + _gray_bits(q, axis_bits)
            point = levels[i] + 1j * levels[::-1][q]
            mapping[bits] = complex(point)
    avg_power = np.mean(np.abs(list(mapping.values())) ** 2)
    norm = math.sqrt(avg_power)
    return {bits: point / norm for bits, point in mapping.items()}


def constellation(modulation: str) -> Dict[Tuple[int, ...], complex]:
    if modulation == "BPSK":
        return {(0,): -1 + 0j, (1,): 1 + 0j}
    if modulation == "QPSK":
        base = {
            (0, 0): 1 + 1j,
            (0, 1): -1 + 1j,
            (1, 1): -1 - 1j,
            (1, 0): 1 - 1j,
        }
        return {bits: point / math.sqrt(2) for bits, point in base.items()}
    if modulation == "16QAM":
        return _square_qam_constellation(16)
    if modulation == "64QAM":
        return _square_qam_constellation(64)
    raise ValueError(f"Unsupported modulation: {modulation}")


def modulate(bits: np.ndarray, modulation: str) -> np.ndarray:
    m = bits_per_symbol(modulation)
    trimmed = bits[: (len(bits) // m) * m]
    groups = trimmed.reshape((-1, m))
    table = constellation(modulation)
    return np.array([table[tuple(int(v) for v in group)] for group in groups], dtype=np.complex128)


def demodulate(symbols: np.ndarray, modulation: str) -> np.ndarray:
    table = constellation(modulation)
    labels = list(table.keys())
    points = np.array([table[label] for label in labels], dtype=np.complex128)
    out: List[int] = []
    for symbol in symbols:
        idx = int(np.argmin(np.abs(symbol - points)))
        out.extend(labels[idx])
    return np.array(out, dtype=np.int8)


def ideal_constellation_points(modulation: str) -> List[dict]:
    table = constellation(modulation)
    return [
        {"x": float(point.real), "y": float(point.imag), "label": "".join(map(str, bits))}
        for bits, point in table.items()
    ]

