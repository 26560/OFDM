from __future__ import annotations

from typing import Dict

from backend.config.defaults import DEFAULT_PARAMS, PARAM_LIMITS
from backend.simulation.ofdm import run_ofdm, run_snr_sweep
from backend.simulation.steps import PIPELINE_STEPS


EXPERIMENTS = [
    {
        "id": "cp",
        "title": "实验 1：CP 的作用",
        "description": "比较 CP 足够长和 CP 太短时，多径回声对 BER 和星座的影响。",
    },
    {
        "id": "snr",
        "title": "实验 2：SNR 对通信质量的影响",
        "description": "降低或提高信噪比，观察星座点扩散和 BER 曲线。",
    },
    {
        "id": "modulation",
        "title": "实验 3：调制阶数的影响",
        "description": "同一 SNR 下比较 QPSK、16QAM、64QAM 的误码差异。",
    },
    {
        "id": "multipath",
        "title": "实验 4：多径信道与均衡",
        "description": "展示多径造成的星座拉伸，以及 ZF/MMSE 均衡后的恢复。",
    },
    {
        "id": "pilots",
        "title": "实验 5：导频与信道估计",
        "description": "打开/关闭导频和信道估计，观察估计曲线和均衡效果。",
    },
    {
        "id": "cfo",
        "title": "实验 6：频偏 CFO 的影响",
        "description": "加入频偏后观察星座旋转、子载波间干扰和 BER 上升。",
    },
]


def default_payload() -> Dict:
    return {"params": DEFAULT_PARAMS, "limits": PARAM_LIMITS, "steps": PIPELINE_STEPS, "experiments": EXPERIMENTS}


def simulate(params: Dict | None) -> Dict:
    result = run_ofdm(params)
    result["visuals"]["berCurve"] = run_snr_sweep(result["params"])
    return result


def run_experiment(experiment_id: str, params: Dict | None = None) -> Dict:
    base = {**DEFAULT_PARAMS, **(params or {})}
    if experiment_id == "cp":
        cases = [
            ("CP 足够长", {**base, "channel_type": "multipath", "cp_length": 16, "equalizer": "ZF", "snr_db": 22}),
            ("CP 太短", {**base, "channel_type": "multipath", "cp_length": 2, "equalizer": "ZF", "snr_db": 22}),
        ]
    elif experiment_id == "snr":
        cases = [
            ("低 SNR", {**base, "snr_db": 6, "channel_type": "awgn"}),
            ("中 SNR", {**base, "snr_db": 16, "channel_type": "awgn"}),
            ("高 SNR", {**base, "snr_db": 28, "channel_type": "awgn"}),
        ]
    elif experiment_id == "modulation":
        cases = [
            ("QPSK", {**base, "modulation": "QPSK", "snr_db": 18}),
            ("16QAM", {**base, "modulation": "16QAM", "snr_db": 18}),
            ("64QAM", {**base, "modulation": "64QAM", "snr_db": 18}),
        ]
    elif experiment_id == "multipath":
        cases = [
            ("无均衡", {**base, "channel_type": "multipath", "equalizer": "none", "snr_db": 22}),
            ("ZF 均衡", {**base, "channel_type": "multipath", "equalizer": "ZF", "snr_db": 22}),
            ("MMSE 均衡", {**base, "channel_type": "multipath", "equalizer": "MMSE", "snr_db": 22}),
        ]
    elif experiment_id == "pilots":
        cases = [
            ("有导频估计", {**base, "pilots_enabled": True, "channel_estimation_enabled": True}),
            ("无导频估计", {**base, "pilots_enabled": False, "channel_estimation_enabled": False}),
        ]
    elif experiment_id == "cfo":
        cases = [
            ("无频偏", {**base, "cfo": 0.0}),
            ("轻微 CFO", {**base, "cfo": 0.06}),
            ("明显 CFO", {**base, "cfo": 0.16}),
        ]
    else:
        cases = [("默认", base)]

    results = []
    for index, (label, case_params) in enumerate(cases):
        result = run_ofdm({**case_params, "seed": int(base.get("seed", 7)) + index})
        results.append({"label": label, "params": result["params"], "metrics": result["metrics"], "visuals": result["visuals"]})
    return {"experiment": experiment_id, "cases": results}

