class AssignmentProblem:
    """
    Representa un problema de asignación (Gestión de Talento).
    Agentes (ej. ingenieros) deben asignarse a tareas (ej. módulos LLM)
    minimizando el costo total (tiempo, días, etc.).
    La matriz debe ser cuadrada; se balancea con filas/columnas ficticias.
    """

    def __init__(
        self,
        agents: list[str],
        tasks: list[str],
        cost_matrix: list[list[float]] | None = None,
    ):
        if not agents:
            raise ValueError("Debe haber al menos un agente.")
        if not tasks:
            raise ValueError("Debe haber al menos una tarea.")

        self.agents: list[str] = [str(a).strip() for a in agents]
        self.tasks: list[str] = [str(t).strip() for t in tasks]

        size = max(len(self.agents), len(self.tasks))
        default_matrix = [[0.0] * len(self.tasks) for _ in range(len(self.agents))]

        self.cost_matrix: list[list[float]] = (
            cost_matrix if cost_matrix is not None else default_matrix
        )
        self._validate_cost_matrix()

    def _validate_cost_matrix(self) -> None:
        """Valida dimensiones y valores no negativos de la matriz de costos."""
        if len(self.cost_matrix) != len(self.agents):
            raise ValueError(
                f"La matriz debe tener {len(self.agents)} filas, "
                f"pero tiene {len(self.cost_matrix)}."
            )
        for i, row in enumerate(self.cost_matrix):
            if len(row) != len(self.tasks):
                raise ValueError(
                    f"La fila {i} debe tener {len(self.tasks)} columnas."
                )
            if any(c < 0 for c in row):
                raise ValueError(
                    f"La fila {i} contiene costos negativos. "
                    "Los costos deben ser no negativos."
                )

    @property
    def is_square(self) -> bool:
        return len(self.agents) == len(self.tasks)

    def balance(self):
        """
        Convierte la matriz a cuadrada agregando agentes o tareas ficticias
        con costo cero si es necesario.
        """
        if self.is_square:
            return

        n_agents = len(self.agents)
        n_tasks = len(self.tasks)

        if n_agents < n_tasks:
            # Faltan agentes -> agregar filas ficticias
            diff = n_tasks - n_agents
            for i in range(diff):
                self.agents.append(f"Ficticio_{n_agents + i + 1}")
                self.cost_matrix.append([0.0] * n_tasks)
        elif n_tasks < n_agents:
            # Faltan tareas -> agregar columnas ficticias
            diff = n_agents - n_tasks
            for i in range(diff):
                self.tasks.append(f"Ficticio_{n_tasks + i + 1}")
                for row in self.cost_matrix:
                    row.append(0.0)

    def to_dict(self) -> dict:
        """Serializa el problema a un diccionario JSON-compatible."""
        return {
            "agents": self.agents,
            "tasks": self.tasks,
            "cost_matrix": self.cost_matrix,
            "is_square": self.is_square,
            "size": len(self.agents),
        }

    def __str__(self) -> str:
        lines = ["=== Problema de Asignación ==="]
        lines.append(f"Agentes (n={len(self.agents)}): {self.agents}")
        lines.append(f"Tareas (n={len(self.tasks)}): {self.tasks}")
        lines.append(
            f"Matriz {'CUADRADA' if self.is_square else 'NO CUADRADA'} "
            f"({len(self.agents)}x{len(self.tasks)})"
        )
        lines.append("Matriz de Costos:")
        for i, row in enumerate(self.cost_matrix):
            lines.append(f"  {self.agents[i]:15s}: {row}")
        return "\n".join(lines)
