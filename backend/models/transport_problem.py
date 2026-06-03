class TransportProblem:
    """
    Representa un problema de transporte para la cadena de suministro.
    Gestiona orígenes (plantas), destinos (centros de distribución),
    ofertas, demandas y la matriz de costos unitarios.
    """

    def __init__(
        self,
        origins: list[str],
        destinations: list[str],
        supplies: list[float],
        demands: list[float],
        cost_matrix: list[list[float]] | None = None,
    ):
        if len(origins) != len(supplies):
            raise ValueError(
                f"Número de orígenes ({len(origins)}) no coincide "
                f"con número de ofertas ({len(supplies)})."
            )
        if len(destinations) != len(demands):
            raise ValueError(
                f"Número de destinos ({len(destinations)}) no coincide "
                f"con número de demandas ({len(demands)})."
            )
        if any(s < 0 for s in supplies):
            raise ValueError("Las ofertas no pueden ser negativas.")
        if any(d < 0 for d in demands):
            raise ValueError("Las demandas no pueden ser negativas.")

        self.origins: list[str] = [str(o).strip() for o in origins]
        self.destinations: list[str] = [str(d).strip() for d in destinations]
        self.supplies: list[float] = [float(s) for s in supplies]
        self.demands: list[float] = [float(d) for d in demands]
        self.cost_matrix: list[list[float]] = (
            cost_matrix
            if cost_matrix is not None
            else [[0.0 for _ in range(len(destinations))] for _ in range(len(origins))]
        )
        self._validate_cost_matrix()

    def _validate_cost_matrix(self) -> None:
        """Valida que la matriz de costos tenga las dimensiones correctas."""
        expected_rows = len(self.origins)
        expected_cols = len(self.destinations)
        if len(self.cost_matrix) != expected_rows:
            raise ValueError(
                f"La matriz de costos debe tener {expected_rows} filas, "
                f"pero tiene {len(self.cost_matrix)}."
            )
        for i, row in enumerate(self.cost_matrix):
            if len(row) != expected_cols:
                raise ValueError(
                    f"La fila {i} de la matriz de costos debe tener "
                    f"{expected_cols} columnas, pero tiene {len(row)}."
                )
            if any(c < 0 for c in row):
                raise ValueError(
                    f"La fila {i} contiene costos negativos. "
                    "Los costos unitarios deben ser no negativos."
                )

    @property
    def total_supply(self) -> float:
        return sum(self.supplies)

    @property
    def total_demand(self) -> float:
        return sum(self.demands)

    @property
    def is_balanced(self) -> bool:
        """Retorna True si la oferta total es igual a la demanda total."""
        return abs(self.total_supply - self.total_demand) < 1e-9

    def balance(self):
        """
        Agrega un origen o destino ficticio con costo cero
        si el problema está desbalanceado.
        """
        if self.is_balanced:
            return

        diff = self.total_supply - self.total_demand

        if diff > 0:
            # Exceso de oferta -> agregar destino ficticio
            self.destinations.append("Ficticio")
            self.demands.append(diff)
            for row in self.cost_matrix:
                row.append(0.0)
        else:
            # Exceso de demanda -> agregar origen ficticio
            self.origins.append("Ficticio")
            self.supplies.append(abs(diff))
            self.cost_matrix.append([0.0 for _ in range(len(self.destinations))])

    def to_dict(self) -> dict:
        """Serializa el problema a un diccionario JSON-compatible."""
        return {
            "origins": self.origins,
            "destinations": self.destinations,
            "supplies": self.supplies,
            "demands": self.demands,
            "cost_matrix": self.cost_matrix,
            "total_supply": self.total_supply,
            "total_demand": self.total_demand,
            "is_balanced": self.is_balanced,
        }

    def __str__(self) -> str:
        lines = ["=== Problema de Transporte ==="]
        lines.append(f"Orígenes (m={len(self.origins)}): {self.origins}")
        lines.append(f"Ofertas: {self.supplies}")
        lines.append(f"Destinos (n={len(self.destinations)}): {self.destinations}")
        lines.append(f"Demandas: {self.demands}")
        lines.append(f"Total Oferta={self.total_supply:.2f}  vs  "
                      f"Total Demanda={self.total_demand:.2f}  "
                      f"[{'BALANCEADO' if self.is_balanced else 'DESBALANCEADO'}]")
        lines.append("Matriz de Costos:")
        for i, row in enumerate(self.cost_matrix):
            lines.append(f"  {self.origins[i]:12s}: {row}")
        return "\n".join(lines)
