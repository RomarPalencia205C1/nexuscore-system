"""
GroqAnalyzer - Envía los resultados de optimización a la API de Groq
para obtener un análisis de alto nivel como Director de Operaciones (COO).
"""

import os
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

API_KEY = os.getenv("GROQ_API_KEY")
if not API_KEY:
    raise RuntimeError(
        "GROQ_API_KEY no encontrada. "
        "Créala en backend/.env con: GROQ_API_KEY=tu_key"
    )

client = Groq(api_key=API_KEY)

TRANSPORT_PROMPT_TEMPLATE = """
Actúa como el Director de Operaciones (COO) de NexusCore Systems, una empresa 
de consultoría en optimización logística. Tu tarea es analizar el siguiente 
problema de TRANSPORTE EN CADENA DE SUMINISTRO resuelto por nuestro sistema.

DATOS DEL PROBLEMA:
- Orígenes (plantas): {origins}
- Ofertas: {supplies}
- Destinos (centros de distribución): {destinations}
- Demandas: {demands}
- Matriz de costos unitarios:
{cost_matrix_str}

SOLUCIÓN OBTENIDA:
- Método: Vogel (VAM) para solución inicial + MODI para optimización
- Costo inicial: ${initial_cost}
- Costo óptimo: ${optimal_cost}
- Mejora: ${improvement} ({improvement_pct}%)
- Asignación óptima (origen → destino: cantidad, costo unitario, costo total):
{allocation_str}
- Iteraciones MODI requeridas: {iterations}

INSTRUCCIONES PARA EL ANÁLISIS:
Redacta un informe ejecutivo breve (máximo 400 palabras) en español que incluya:
1. Resumen ejecutivo de la solución (interpretación de la asignación)
2. Análisis del impacto logístico (eficiencia de rutas, utilización de capacidad)
3. Recomendaciones operativas basadas en los resultados
4. Identificación de oportunidades de mejora (rutas costosas, cuellos de botella)

Firma el informe como: "NexusCore Systems — Dirección de Operaciones"
"""

ASSIGNMENT_PROMPT_TEMPLATE = """
Actúa como el Director de Operaciones (COO) de NexusCore Systems, una empresa 
de consultoría en optimización de talento. Tu tarea es analizar el siguiente 
problema de ASIGNACIÓN DE INGENIEROS A MÓDULOS LLM resuelto por nuestro sistema.

DATOS DEL PROBLEMA:
- Ingenieros disponibles: {agents}
- Módulos LLM a desarrollar: {tasks}
- Matriz de tiempos estimados (días):
{cost_matrix_str}

SOLUCIÓN OBTENIDA:
- Método: Algoritmo Húngaro (Munkres)
- Tiempo total mínimo: {optimal_cost} días
- Asignación óptima (ingeniero → módulo: días):
{assignment_str}

INSTRUCCIONES PARA EL ANÁLISIS:
Redacta un informe ejecutivo breve (máximo 400 palabras) en español que incluya:
1. Resumen ejecutivo de la asignación (quién hace qué y por qué)
2. Análisis de carga de trabajo y eficiencia del equipo
3. Recomendaciones de gestión de talento basadas en los resultados
4. Identificación de riesgos (asignaciones con tiempos altos, dependencias)

Firma el informe como: "NexusCore Systems — Dirección de Operaciones"
"""


def _format_matrix(matrix: list[list[float]], row_labels: list[str],
                   col_labels: list[str]) -> str:
    lines = []
    header = f"{'':12s}" + "".join(f"{c:>12s}" for c in col_labels)
    lines.append(header)
    for i, row in enumerate(matrix):
        vals = "".join(f"{v:>12.2f}" for v in row)
        lines.append(f"{row_labels[i]:12s}{vals}")
    return "\n".join(lines)


def _format_allocation(allocation: list[list | None],
                       origins: list[str], destinations: list[str],
                       cost_matrix: list[list[float]]) -> str:
    lines = []
    for i, row in enumerate(allocation):
        for j, cell in enumerate(row):
            if cell is not None:
                amount = cell.get("amount", cell) if isinstance(cell, dict) else cell
                cost = cost_matrix[i][j]
                total = amount * cost
                lines.append(
                    f"  {origins[i]:12s} → {destinations[j]:12s}  "
                    f"{amount:>8.2f} unidades  × ${cost:.2f}  = ${total:.2f}"
                )
    return "\n".join(lines)


def analyze_transport(
    origins: list[str],
    destinations: list[str],
    supplies: list[float],
    demands: list[float],
    cost_matrix: list[list[float]],
    initial_allocation: list,
    optimal_allocation: list,
    initial_cost: float,
    optimal_cost: float,
    iterations: int,
) -> str:
    """Envía el problema de transporte a Groq y retorna el análisis."""
    improvement = initial_cost - optimal_cost
    improvement_pct = (
        (improvement / initial_cost) * 100 if initial_cost > 0 else 0
    )

    prompt = TRANSPORT_PROMPT_TEMPLATE.format(
        origins=origins,
        supplies=supplies,
        destinations=destinations,
        demands=demands,
        cost_matrix_str=_format_matrix(cost_matrix, origins, destinations),
        initial_cost=initial_cost,
        optimal_cost=optimal_cost,
        improvement=round(improvement, 2),
        improvement_pct=round(improvement_pct, 1),
        allocation_str=_format_allocation(
            optimal_allocation, origins, destinations, cost_matrix
        ),
        iterations=iterations,
    )

    completion = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": "Eres un COO experto en optimización logística. "
                           "Tus informes son concisos, técnicos y accionables.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.5,
        max_tokens=800,
    )

    return completion.choices[0].message.content


def analyze_assignment(
    agents: list[str],
    tasks: list[str],
    cost_matrix: list[list[float]],
    assignment: list[dict],
    optimal_cost: float,
) -> str:
    """Envía el problema de asignación a Groq y retorna el análisis."""
    prompt = ASSIGNMENT_PROMPT_TEMPLATE.format(
        agents=agents,
        tasks=tasks,
        cost_matrix_str=_format_matrix(cost_matrix, agents, tasks),
        optimal_cost=optimal_cost,
        assignment_str="\n".join(
            f"  {a['agent']:15s} → {a['task']:15s}  {a['cost']} días"
            for a in assignment
        ),
    )

    completion = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": "Eres un COO experto en gestión de talento y "
                           "optimización de equipos de ingeniería.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.5,
        max_tokens=800,
    )

    return completion.choices[0].message.content
