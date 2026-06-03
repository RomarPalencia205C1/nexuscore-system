"""
TransportSolver - Algoritmo de Transporte (Vogel + MODI)
Resuelve problemas de minimización de costo en cadenas de suministro.
"""

from .transport_problem import TransportProblem


class TransportSolver:
    """
    Solver completo para el problema de transporte.
    Fase 1: Solución inicial factible (Vogel - VAM)
    Fase 2: Optimización (MODI - Modified Distribution)
    """

    def __init__(self, problem: TransportProblem):
        if not problem.is_balanced:
            raise ValueError("El problema debe estar balanceado antes de resolver.")
        self.problem = problem
        self.m = len(problem.origins)
        self.n = len(problem.destinations)
        self.costs = problem.cost_matrix
        self.supplies = problem.supplies
        self.demands = problem.demands

        self.allocation: list[list[float]] = [
            [0.0 for _ in range(self.n)] for _ in range(self.m)
        ]
        self.iterations: list[dict] = []
        self.optimal_allocation: list[list[float]] | None = None
        self.optimal_cost: float | None = None
        self.total_iterations: int = 0

    # ------------------------------------------------------------------
    #  VOGEL'S APPROXIMATION METHOD (VAM)
    # ------------------------------------------------------------------

    def _vam(self) -> list[list[float]]:
        """
        Encuentra una solución básica factible inicial usando
        el método de aproximación de Vogel (VAM).
        """
        supply = self.supplies[:]
        demand = self.demands[:]
        alloc = [[0.0 for _ in range(self.n)] for _ in range(self.m)]

        active_rows = list(range(self.m))
        active_cols = list(range(self.n))

        while active_rows and active_cols:
            # 1) Penalizaciones por fila
            row_pen: dict[int, float] = {}
            for i in active_rows:
                vals = sorted([(self.costs[i][j], j) for j in active_cols],
                              key=lambda x: x[0])
                row_pen[i] = vals[1][0] - vals[0][0] if len(vals) >= 2 else vals[0][0]

            # 2) Penalizaciones por columna
            col_pen: dict[int, float] = {}
            for j in active_cols:
                vals = sorted([(self.costs[i][j], i) for i in active_rows],
                              key=lambda x: x[0])
                col_pen[j] = vals[1][0] - vals[0][0] if len(vals) >= 2 else vals[0][0]

            max_r = max(row_pen.values()) if row_pen else -1.0
            max_c = max(col_pen.values()) if col_pen else -1.0

            if max_r >= max_c:
                i = max(row_pen, key=row_pen.get)
                j = min(active_cols, key=lambda c: self.costs[i][c])
            else:
                j = max(col_pen, key=col_pen.get)
                i = min(active_rows, key=lambda r: self.costs[r][j])

            amount = min(supply[i], demand[j])
            alloc[i][j] = amount
            supply[i] -= amount
            demand[j] -= amount

            if supply[i] < 1e-9:
                active_rows.remove(i)
            if demand[j] < 1e-9:
                active_cols.remove(j)

        # 3) Asegurar m+n-1 celdas básicas (manejar degeneración)
        basic = [(i, j) for i in range(self.m) for j in range(self.n)
                 if alloc[i][j] > 1e-9]
        expected = self.m + self.n - 1
        if len(basic) < expected:
            alloc = self._fix_degeneracy(alloc, basic, expected)

        self.allocation = alloc
        return alloc

    def _fix_degeneracy(
        self, alloc: list[list[float]],
        basic: list[tuple[int, int]], expected: int
    ) -> list[list[float]]:
        """Agrega epsilons a celdas no-básicas hasta tener m+n-1 celdas básicas."""
        basic_set = set(basic)
        for i in range(self.m):
            for j in range(self.n):
                if len(basic_set) >= expected:
                    break
                if (i, j) not in basic_set:
                    alloc[i][j] = 1e-6
                    basic_set.add((i, j))
        return alloc

    # ------------------------------------------------------------------
    #  CÉLDAS BÁSICAS Y POTENCIALES
    # ------------------------------------------------------------------

    def _get_basic_cells(self) -> list[tuple[int, int]]:
        return [(i, j) for i in range(self.m) for j in range(self.n)
                if self.allocation[i][j] > 1e-9]

    def _compute_potentials(self) -> tuple[list[float | None], list[float | None]]:
        """Calcula u_i y v_j usando las celdas básicas."""
        u: list[float | None] = [None] * self.m
        v: list[float | None] = [None] * self.n
        u[0] = 0.0

        basic = self._get_basic_cells()
        changed = True
        while changed:
            changed = False
            for i, j in basic:
                if u[i] is not None and v[j] is None:
                    v[j] = self.costs[i][j] - u[i]
                    changed = True
                elif v[j] is not None and u[i] is None:
                    u[i] = self.costs[i][j] - v[j]
                    changed = True
                # handle None for both
                elif u[i] is not None and v[j] is not None:
                    pass
                # if both None, skip this iteration

        return u, v

    # ------------------------------------------------------------------
    #  CICLO DE AJUSTE (STEPPING STONE)
    # ------------------------------------------------------------------

    def _find_cycle(self, enter_i: int, enter_j: int) -> list[tuple[int, int, int]]:
        """
        Encuentra el ciclo cerrado comenzando en la celda entrante,
        alternando movimientos horizontales y verticales solo sobre
        celdas básicas.
        Retorna [(i, j, signo), ...]  signo: +1 ó -1.
        """
        basic = set(self._get_basic_cells())
        basic.add((enter_i, enter_j))

        def backtrack(
            ci: int, cj: int, path: list[tuple[int, int]], horizontal: bool
        ) -> list[tuple[int, int]] | None:
            if len(path) > 2 and ci == enter_i and cj == enter_j:
                return path[:-1]

            if horizontal:
                for j in range(self.n):
                    if j != cj and (ci, j) in basic:
                        if len(path) <= 2 or (ci, j) != path[0]:
                            res = backtrack(ci, j, path + [(ci, j)], False)
                            if res:
                                return res
            else:
                for i in range(self.m):
                    if i != ci and (i, cj) in basic:
                        if len(path) <= 2 or (i, cj) != path[0]:
                            res = backtrack(i, cj, path + [(i, cj)], True)
                            if res:
                                return res
            return None

        cycle = backtrack(enter_i, enter_j, [(enter_i, enter_j)], True)
        if not cycle:
            cycle = backtrack(enter_i, enter_j, [(enter_i, enter_j)], False)

        if cycle:
            result: list[tuple[int, int, int]] = [
                (enter_i, enter_j, 1)
            ]
            for k in range(1, len(cycle)):
                result.append((cycle[k][0], cycle[k][1], -1 if k % 2 == 1 else 1))
            return result
        return []

    # ------------------------------------------------------------------
    #  MODI - OPTIMIZACIÓN
    # ------------------------------------------------------------------

    def _modi(self) -> list[list[float]]:
        """Modified Distribution Method: optimiza la solución VAM."""
        self.iterations = []
        self.total_iterations = 0
        MAX_ITER = 500

        while self.total_iterations < MAX_ITER:
            self.total_iterations += 1
            u, v = self._compute_potentials()

            # Calcular costos reducidos para celdas no-básicas
            basic_set = set(self._get_basic_cells())
            min_d = float("inf")
            enter_i = enter_j = -1

            for i in range(self.m):
                for j in range(self.n):
                    if (i, j) in basic_set:
                        continue
                    d = self.costs[i][j] - (u[i] or 0.0) - (v[j] or 0.0)
                    if d < min_d:
                        min_d = d
                        enter_i, enter_j = i, j

            # Guardar iteración
            self.iterations.append({
                "iteration": self.total_iterations,
                "u": [round(x, 4) if x is not None else None for x in u],
                "v": [round(x, 4) if x is not None else None for x in v],
                "min_reduced_cost": round(min_d, 4),
                "entering_cell": [enter_i, enter_j] if min_d < -1e-9 else None,
                "cost": round(self._compute_cost(self.allocation), 4),
            })

            if min_d >= -1e-9:
                # Óptimo encontrado
                break

            # Encontrar ciclo de ajuste
            cycle = self._find_cycle(enter_i, enter_j)
            if not cycle:
                break

            # Determinar theta (mínimo valor en celdas con signo -)
            theta = float("inf")
            for i, j, sign in cycle:
                if sign == -1:
                    theta = min(theta, self.allocation[i][j])

            # Ajustar asignaciones a lo largo del ciclo
            for i, j, sign in cycle:
                if sign == 1:
                    self.allocation[i][j] += theta
                else:
                    self.allocation[i][j] -= theta

            # Eliminar valores cercanos a cero
            for i in range(self.m):
                for j in range(self.n):
                    if 0 < self.allocation[i][j] < 1e-9:
                        self.allocation[i][j] = 0.0

        self.optimal_allocation = [row[:] for row in self.allocation]
        self.optimal_cost = self._compute_cost(self.allocation)
        return self.optimal_allocation

    # ------------------------------------------------------------------
    #  CÁLCULO DE COSTO TOTAL
    # ------------------------------------------------------------------

    def _compute_cost(self, alloc: list[list[float]]) -> float:
        total = 0.0
        for i in range(self.m):
            for j in range(self.n):
                if alloc[i][j] > 1e-9:
                    total += alloc[i][j] * self.costs[i][j]
        return total

    # ------------------------------------------------------------------
    #  MÉTODO PRINCIPAL
    # ------------------------------------------------------------------

    def solve(self) -> dict:
        """Ejecuta VAM + MODI y retorna el resultado completo."""
        initial = self._vam()
        initial_cost = self._compute_cost(initial)

        optimal = self._modi()

        # Construir matrices para respuesta
        def build_matrix(alloc):
            rows = []
            for i in range(self.m):
                row = []
                for j in range(self.n):
                    val = alloc[i][j]
                    if val > 1e-9:
                        cost = self.costs[i][j]
                        row.append({
                            "amount": round(val, 4),
                            "cost": cost,
                            "total": round(val * cost, 4),
                        })
                    else:
                        row.append(None)
                rows.append(row)
            return rows

        return {
            "origins": self.problem.origins,
            "destinations": self.problem.destinations,
            "supplies": self.supplies,
            "demands": self.demands,
            "cost_matrix": self.costs,
            "initial_allocation": build_matrix(initial),
            "initial_cost": round(initial_cost, 4),
            "optimal_allocation": build_matrix(optimal),
            "optimal_cost": round(self.optimal_cost or 0, 4),
            "iterations": self.iterations,
            "total_iterations": self.total_iterations,
        }
