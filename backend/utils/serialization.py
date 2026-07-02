from typing import Iterable, List

import numpy as np


def complex_points(values: Iterable[complex], limit: int | None = None) -> List[dict]:
    arr = np.asarray(list(values), dtype=np.complex128)
    if limit is not None:
        arr = arr[:limit]
    return [{"x": float(v.real), "y": float(v.imag), "mag": float(abs(v))} for v in arr]


def real_series(values: Iterable[float], limit: int | None = None) -> List[dict]:
    arr = np.asarray(list(values), dtype=float)
    if limit is not None:
        arr = arr[:limit]
    return [{"x": int(i), "y": float(v)} for i, v in enumerate(arr)]


def complex_wave(values: Iterable[complex], limit: int | None = None) -> List[dict]:
    arr = np.asarray(list(values), dtype=np.complex128)
    if limit is not None:
        arr = arr[:limit]
    return [
        {"x": int(i), "real": float(v.real), "imag": float(v.imag), "mag": float(abs(v))}
        for i, v in enumerate(arr)
    ]


def db_series(values: Iterable[complex], limit: int | None = None) -> List[dict]:
    arr = np.asarray(list(values), dtype=np.complex128)
    if limit is not None:
        arr = arr[:limit]
    mags = 20 * np.log10(np.maximum(np.abs(arr), 1e-9))
    return [{"x": int(i), "y": float(v)} for i, v in enumerate(mags)]

