DEFAULT_PARAMS = {
    "modulation": "QPSK",
    "fft_size": 64,
    "active_subcarriers": 48,
    "cp_length": 16,
    "symbol_count": 8,
    "snr_db": 22.0,
    "channel_type": "multipath",
    "cfo": 0.0,
    "equalizer": "ZF",
    "pilots_enabled": True,
    "channel_estimation_enabled": True,
    "sync_error_enabled": False,
    "coding_interleaving_enabled": False,
    "seed": 7,
}

PARAM_LIMITS = {
    "fft_size": [32, 64, 128, 256],
    "active_subcarriers": [16, 240],
    "cp_length": [0, 64],
    "symbol_count": [1, 24],
    "snr_db": [-2.0, 40.0],
    "cfo": [-0.25, 0.25],
}

