"""
NEXUSCORE SYSTEMS - API Backend
FastAPI server para los módulos de Transporte y Asignación.
"""

import sys
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

sys.setrecursionlimit(10000)

from models import TransportProblem, AssignmentProblem, TransportSolver, HungarianSolver
from groq_analyzer import analyze_transport, analyze_assignment

app = FastAPI(
    title="NEXUSCORE SYSTEMS API",
    description="Backend para resolución de problemas de Transporte y Asignación",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Modelos Pydantic para validación de datos de entrada
# ---------------------------------------------------------------------------


class TransportInput(BaseModel):
    origins: list[str] = Field(..., min_length=1, description="Nombres de los orígenes")
    destinations: list[str] = Field(..., min_length=1, description="Nombres de los destinos")
    supplies: list[float] = Field(..., min_length=1, description="Ofertas de cada origen")
    demands: list[float] = Field(..., min_length=1, description="Demandas de cada destino")
    cost_matrix: list[list[float]] | None = Field(None, description="Matriz de costos m x n")

    @field_validator("supplies")
    @classmethod
    def supplies_non_negative(cls, v: list[float]) -> list[float]:
        if any(s < 0 for s in v):
            raise ValueError("Las ofertas no pueden ser negativas.")
        return v

    @field_validator("demands")
    @classmethod
    def demands_non_negative(cls, v: list[float]) -> list[float]:
        if any(d < 0 for d in v):
            raise ValueError("Las demandas no pueden ser negativas.")
        return v


class AssignmentInput(BaseModel):
    agents: list[str] = Field(..., min_length=1, description="Nombres de los agentes")
    tasks: list[str] = Field(..., min_length=1, description="Nombres de las tareas")
    cost_matrix: list[list[float]] | None = Field(None, description="Matriz de costos")

    @field_validator("cost_matrix")
    @classmethod
    def check_cost_matrix(cls, v: list[list[float]] | None) -> list[list[float]] | None:
        if v is not None:
            if not v or not v[0]:
                raise ValueError("La matriz de costos no puede estar vacía.")
            n_cols = len(v[0])
            for i, row in enumerate(v):
                if len(row) != n_cols:
                    raise ValueError(
                        f"Todas las filas deben tener el mismo número de columnas. "
                        f"Fila 0: {n_cols}, fila {i}: {len(row)}."
                    )
                if any(c < 0 for c in row):
                    raise ValueError("Los costos no pueden ser negativos.")
        return v


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.post("/api/transport/balance")
def balance_transport(data: TransportInput):
    """
    Recibe los datos de un problema de transporte y retorna la versión
    balanceada (agrega origen/destino ficticio si es necesario).
    """
    try:
        problem = TransportProblem(
            origins=data.origins,
            destinations=data.destinations,
            supplies=data.supplies,
            demands=data.demands,
            cost_matrix=data.cost_matrix,
        )
        problem.balance()
        return problem.to_dict()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/assignment/balance")
def balance_assignment(data: AssignmentInput):
    """
    Recibe los datos de un problema de asignación y retorna la versión
    balanceada (matriz cuadrada con ficticios si es necesario).
    """
    try:
        problem = AssignmentProblem(
            agents=data.agents,
            tasks=data.tasks,
            cost_matrix=data.cost_matrix,
        )
        problem.balance()
        return problem.to_dict()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/transport/solve")
def solve_transport(data: TransportInput):
    """
    Recibe un problema de transporte, lo balancea automáticamente
    si es necesario y lo resuelve usando VAM + MODI.
    Retorna matrices de asignación, costos e iteraciones.
    """
    try:
        problem = TransportProblem(
            origins=data.origins,
            destinations=data.destinations,
            supplies=data.supplies,
            demands=data.demands,
            cost_matrix=data.cost_matrix,
        )
        problem.balance()
        solver = TransportSolver(problem)
        return solver.solve()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno al resolver: {str(e)}")


@app.post("/api/assignment/solve")
def solve_assignment(data: AssignmentInput):
    """
    Recibe un problema de asignación, lo balancea automáticamente
    y lo resuelve usando el Método Húngaro.
    Retorna matriz de asignación, costo óptimo y todos los pasos.
    """
    try:
        problem = AssignmentProblem(
            agents=data.agents,
            tasks=data.tasks,
            cost_matrix=data.cost_matrix,
        )
        problem.balance()
        solver = HungarianSolver(problem)
        return solver.solve()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno al resolver: {str(e)}")


# ---------------------------------------------------------------------------
# Modelos para análisis con IA
# ---------------------------------------------------------------------------


class TransportAnalysisInput(BaseModel):
    origins: list[str]
    destinations: list[str]
    supplies: list[float]
    demands: list[float]
    cost_matrix: list[list[float]]
    initial_allocation: list
    optimal_allocation: list
    initial_cost: float
    optimal_cost: float
    iterations: int


class AssignmentAnalysisInput(BaseModel):
    agents: list[str]
    tasks: list[str]
    cost_matrix: list[list[float]]
    assignment: list[dict]
    optimal_cost: float


# ---------------------------------------------------------------------------
# Endpoints de análisis con IA
# ---------------------------------------------------------------------------


@app.post("/api/analyze/transport")
def analyze_transport_endpoint(data: TransportAnalysisInput):
    """
    Envía los resultados del problema de transporte a Groq
    para obtener un análisis del COO.
    """
    try:
        report = analyze_transport(
            origins=data.origins,
            destinations=data.destinations,
            supplies=data.supplies,
            demands=data.demands,
            cost_matrix=data.cost_matrix,
            initial_allocation=data.initial_allocation,
            optimal_allocation=data.optimal_allocation,
            initial_cost=data.initial_cost,
            optimal_cost=data.optimal_cost,
            iterations=data.iterations,
        )
        return {"analysis": report, "status": "ok"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al analizar: {str(e)}")


@app.post("/api/analyze/assignment")
def analyze_assignment_endpoint(data: AssignmentAnalysisInput):
    """
    Envía los resultados del problema de asignación a Groq
    para obtener un análisis del COO.
    """
    try:
        report = analyze_assignment(
            agents=data.agents,
            tasks=data.tasks,
            cost_matrix=data.cost_matrix,
            assignment=data.assignment,
            optimal_cost=data.optimal_cost,
        )
        return {"analysis": report, "status": "ok"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al analizar: {str(e)}")


@app.get("/api/health")
def health_check():
    return {"status": "ok", "system": "NEXUSCORE SYSTEMS"}
