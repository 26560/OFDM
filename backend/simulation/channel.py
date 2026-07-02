from typing import Tuple

import numpy as np


def channel_impulse(channel_type: str) -> np.ndarray:
    if channel_type == "ideal" or channel_type == "awgn":
        return np.array([1 + 0j], dtype=np.complex128)
    if channel_type == "multipath":
        taps = np.array([1.0, 0.55 * np.exp(1j * 0.65), 0.28 * np.exp(-1j * 1.7), 0.12 * np.exp(1j * 2.2)])
        return taps / np.sqrt(np.sum(np.abs(taps) ** 2))
    raise ValueError(f"Unsupported channel type: {channel_type}")


def apply_channel(
    signal: np.ndarray,
    channel_type: str,
    snr_db: float,
    fft_size: int,
    cfo: float,
    sync_error_enabled: bool,
    rng: np.random.Generator,
) -> Tuple[np.ndarray, np.ndarray, float]:
    h = channel_impulse(channel_type)
    if channel_type == "ideal":
        y = signal.copy()
    else:
        y = np.convolve(signal, h, mode="full")[: len(signal)]

    if abs(cfo) > 1e-12:
        n = np.arange(len(y))
        y = y * np.exp(1j * 2 * np.pi * cfo * n / fft_size)

    if sync_error_enabled and len(y) > 4:
        y = np.concatenate([y[2:], np.zeros(2, dtype=np.complex128)])

    signal_power = float(np.mean(np.abs(y) ** 2)) if len(y) else 1.0
    if channel_type == "ideal":
        noise_power = 0.0
        return y, h, noise_power

    noise_power = signal_power / (10 ** (snr_db / 10))
    noise = np.sqrt(noise_power / 2) * (rng.normal(size=len(y)) + 1j * rng.normal(size=len(y)))
    return y + noise, h, float(noise_power)


def frequency_response(h: np.ndarray, fft_size: int) -> np.ndarray:
    return np.fft.fft(h, fft_size)

