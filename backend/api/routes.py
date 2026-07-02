from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field

from backend.services.simulation_service import default_payload, run_experiment, simulate
from backend.simulation.ofdm import run_snr_sweep
from backend.simulation.steps import PIPELINE_STEPS


class SimulationRequest(BaseModel):
    params: Dict[str, Any] = Field(default_factory=dict)


class ExperimentRequest(BaseModel):
    experiment: str
    params: Dict[str, Any] = Field(default_factory=dict)


class SweepRequest(BaseModel):
    params: Dict[str, Any] = Field(default_factory=dict)
    points: Optional[List[float]] = None


router = APIRouter(prefix="/api")


@router.get("/defaults")
def defaults() -> Dict[str, Any]:
    return default_payload()


@router.get("/steps")
def steps() -> List[Dict[str, Any]]:
    return PIPELINE_STEPS


@router.post("/simulate")
def run_simulation(request: SimulationRequest) -> Dict[str, Any]:
    return simulate(request.params)


@router.post("/experiment")
def experiment(request: ExperimentRequest) -> Dict[str, Any]:
    return run_experiment(request.experiment, request.params)


@router.post("/sweep")
def sweep(request: SweepRequest) -> Dict[str, Any]:
    return {"curve": run_snr_sweep(request.params, request.points)}

