"""
HungarianSolver - Algoritmo Húngaro para el problema de asignación.
Resuelve problemas de minimización (ej. tiempo de ingenieros a módulos LLM).
Muestra todos los pasos explícitos del algoritmo.
"""

from .assignment_problem import AssignmentProblem


class HungarianSolver:
    """
    Implementación del Método Húngaro (algoritmo de Munkres).
    Paso a paso con registro de cada etapa.
    """

    def __init__(self, problem: AssignmentProblem):
        if not problem.is_square:
            raise ValueError("La matriz debe ser cuadrada. Balancee primero.")
        self.problem = problem
        self.n = len(problem.agents)
        self.original_costs = problem.cost_matrix

        # Matriz de trabajo (se modifica durante el algoritmo)
        self.matrix = [row[:] for row in self.original_costs]

        # Marcas: 0 = nada, 1 = estrella (starred), 2 = prima (primed)
        self.stars: list[list[int]] = [[0] * self.n for _ in range(self.n)]

        self.steps_log: list[dict] = []
        self.final_assignment: list[tuple[int, int]] = []
        self.total_cost: float | None = None

    # ------------------------------------------------------------------
    #  REGISTRO DE PASOS
    # ------------------------------------------------------------------

    def _log(self, title: str, matrix: list[list[float]],
             rows_reduced: list[float] | None = None,
             cols_reduced: list[float] | None = None,
             cover_rows: list[int] | None = None,
             cover_cols: list[int] | None = None,
             min_uncovered: float | None = None,
             stars: list[list[int]] | None = None,
             assignment: list | None = None) -> None:
        entry: dict = {
            "title": title,
            "matrix": [[round(v, 4) for v in row] for row in matrix],
        }
        if rows_reduced is not None:
            entry["rows_reduced"] = rows_reduced
        if cols_reduced is not None:
            entry["cols_reduced"] = cols_reduced
        if cover_rows is not None:
            entry["cover_rows"] = cover_rows
        if cover_cols is not None:
            entry["cover_cols"] = cover_cols
        if min_uncovered is not None:
            entry["min_uncovered"] = round(min_uncovered, 4)
        if stars is not None:
            entry["stars"] = stars
        if assignment is not None:
            entry["assignment"] = assignment
        self.steps_log.append(entry)

    # ------------------------------------------------------------------
    #  PASO 1: REDUCCIÓN DE FILAS
    # ------------------------------------------------------------------

    def _step1_row_reduction(self) -> None:
        rows_min: list[float] = []
        for i in range(self.n):
            min_val = min(self.matrix[i])
            rows_min.append(min_val)
            if min_val > 0:
                for j in range(self.n):
                    self.matrix[i][j] -= min_val
        self._log(
            "Paso 1: Reducción de Filas",
            self.matrix,
            rows_reduced=[round(v, 4) for v in rows_min],
        )

    # ------------------------------------------------------------------
    #  PASO 2: REDUCCIÓN DE COLUMNAS
    # ------------------------------------------------------------------

    def _step2_col_reduction(self) -> None:
        cols_min: list[float] = []
        for j in range(self.n):
            min_val = min(self.matrix[i][j] for i in range(self.n))
            cols_min.append(min_val)
            if min_val > 0:
                for i in range(self.n):
                    self.matrix[i][j] -= min_val
        self._log(
            "Paso 2: Reducción de Columnas",
            self.matrix,
            cols_reduced=[round(v, 4) for v in cols_min],
        )

    # ------------------------------------------------------------------
    #  PASO 3: CUBRIR CEROS CON MÍNIMAS LÍNEAS
    # ------------------------------------------------------------------

    def _maximum_matching(self) -> tuple[list[int], list[int]]:
        """
        Encuentra el matching máximo de ceros en la matriz.
        Retorna (row_match, col_match) donde row_match[i] = j o -1.
        Usa DFS con caminos aumentantes (algoritmo de Kuhn).
        """
        # Construir lista de adyacencia: ceros en cada fila
        zeros: list[list[int]] = []
        for i in range(self.n):
            row_zeros = [j for j in range(self.n)
                         if abs(self.matrix[i][j]) < 1e-9]
            zeros.append(row_zeros)

        row_match = [-1] * self.n
        col_match = [-1] * self.n

        def dfs(u: int, seen: list[bool]) -> bool:
            for v in zeros[u]:
                if not seen[v]:
                    seen[v] = True
                    if col_match[v] == -1 or dfs(col_match[v], seen):
                        col_match[v] = u
                        row_match[u] = v
                        return True
            return False

        for i in range(self.n):
            seen = [False] * self.n
            dfs(i, seen)

        return row_match, col_match

    def _min_cover(self) -> tuple[list[int], list[int]]:
        """
        Encuentra la cobertura mínima de ceros usando
        el teorema de König: de un matching máximo se obtiene
        una cubierta mínima de vértices.

        Retorna (covered_rows, covered_cols): listas de índices.
        """
        row_match, col_match = self._maximum_matching()

        # Encontrar matching máximo: conjunto de aristas que son ceros
        # y están en el matching
        matched_rows = set(i for i in range(self.n) if row_match[i] != -1)
        matched_cols = set(col_match[j] for j in range(self.n) if col_match[j] != -1)

        # Marcar filas no matchadas
        rows_not_matched = [i for i in range(self.n) if row_match[i] == -1]

        # Alternating BFS/DFS: marcar vértices alcanzables desde
        # filas no matchadas mediante caminos alternantes
        marked_rows = set(rows_not_matched)
        marked_cols: set[int] = set()

        changed = True
        while changed:
            changed = False
            # Desde filas marcadas, seguir ceros no matchados a columnas
            for i in list(marked_rows):
                for j in range(self.n):
                    if abs(self.matrix[i][j]) < 1e-9:
                        if j not in marked_cols and (i, j) not in [
                            (i, row_match[i]) for i in range(self.n)
                            if row_match[i] != -1
                        ]:
                            # Solo seguir si NO es arista del matching
                            marked_cols.add(j)
                            changed = True
            # Desde columnas marcadas, seguir aristas matchadas a filas
            for j in list(marked_cols):
                if col_match[j] != -1:
                    i = col_match[j]
                    if i not in marked_rows:
                        marked_rows.add(i)
                        changed = True

        # Cubierta: (filas NO marcadas) U (columnas SÍ marcadas)
        covered_rows = [i for i in range(self.n) if i not in marked_rows]
        covered_cols = list(marked_cols)

        return covered_rows, covered_cols

    # ------------------------------------------------------------------
    #  PASO 5: AJUSTAR MATRIZ
    # ------------------------------------------------------------------

    def _adjust_matrix(self, covered_rows: list[int],
                       covered_cols: list[int]) -> float:
        """Encuentra el mínimo valor no cubierto y ajusta la matriz."""
        min_val = float("inf")
        for i in range(self.n):
            for j in range(self.n):
                if i not in covered_rows and j not in covered_cols:
                    min_val = min(min_val, self.matrix[i][j])

        if min_val == float("inf"):
            return 0.0

        for i in range(self.n):
            for j in range(self.n):
                if i not in covered_rows and j not in covered_cols:
                    self.matrix[i][j] -= min_val
                elif i in covered_rows and j in covered_cols:
                    self.matrix[i][j] += min_val

        return min_val

    # ------------------------------------------------------------------
    #  EXTRAER ASIGNACIÓN ÓPTIMA
    # ------------------------------------------------------------------

    def _extract_assignment(self) -> list[tuple[int, int]]:
        """
        Una vez que tenemos una matriz donde el #líneas = n,
        encontramos un matching perfecto de ceros.
        """
        row_match, col_match = self._maximum_matching()
        assignment = []
        for i in range(self.n):
            if row_match[i] != -1:
                assignment.append((i, row_match[i]))
        return assignment

    # ------------------------------------------------------------------
    #  MÉTODO PRINCIPAL
    # ------------------------------------------------------------------

    def solve(self) -> dict:
        """Ejecuta el algoritmo húngaro completo y retorna pasos + resultado."""

        # Paso 1: Reducción de filas
        self._step1_row_reduction()

        # Paso 2: Reducción de columnas
        self._step2_col_reduction()

        # Pasos 3-6: Iterar
        iteration = 0
        while True:
            iteration += 1
            covered_rows, covered_cols = self._min_cover()
            num_lines = len(covered_rows) + len(covered_cols)

            self._log(
                f"Iteración {iteration}: Cubrir Ceros",
                self.matrix,
                cover_rows=covered_rows,
                cover_cols=covered_cols,
            )

            if num_lines >= self.n:
                break

            # Ajustar matriz
            min_val = self._adjust_matrix(covered_rows, covered_cols)
            self._log(
                f"Iteración {iteration}: Ajuste (mín={min_val})",
                self.matrix,
                cover_rows=covered_rows,
                cover_cols=covered_cols,
                min_uncovered=min_val,
            )

        # Extraer asignación
        assignment = self._extract_assignment()

        # Calcular costo total con matriz original
        total = 0.0
        for i, j in assignment:
            total += self.original_costs[i][j]

        self.final_assignment = assignment
        self.total_cost = total

        # Construir matriz de asignación para respuesta
        alloc_matrix = [[None] * self.n for _ in range(self.n)]
        for i, j in assignment:
            alloc_matrix[i][j] = {
                "agent": self.problem.agents[i],
                "task": self.problem.tasks[j],
                "cost": self.original_costs[i][j],
            }

        return {
            "agents": self.problem.agents,
            "tasks": self.problem.tasks,
            "original_costs": self.original_costs,
            "optimal_cost": round(total, 4),
            "assignment": [
                {
                    "agent": self.problem.agents[i],
                    "task": self.problem.tasks[j],
                    "cost": self.original_costs[i][j],
                    "agent_index": i,
                    "task_index": j,
                }
                for i, j in assignment
            ],
            "assignment_matrix": alloc_matrix,
            "steps": self.steps_log,
            "total_iterations": iteration,
        }
