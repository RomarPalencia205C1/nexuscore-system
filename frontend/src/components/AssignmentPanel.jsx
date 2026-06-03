import { useState, useRef } from "react";
import { solveAssignment, analyzeAssignment } from "../api";
import { exportAssignmentPdf } from "../utils/exportPdf";

const DEFAULT_N = 4;
const DEFAULT_AGENTS = ["Ing. Ana", "Ing. Luis", "Ing. Carla", "Ing. Pedro"];
const DEFAULT_TASKS = ["LLM-Alpha", "LLM-Beta", "LLM-Gamma", "LLM-Delta"];
const DEFAULT_COSTS = [
  [12, 9, 11, 8],
  [10, 14, 12, 11],
  [8, 11, 15, 9],
  [9, 10, 12, 13],
];

function createArray(len, fn) {
  return Array.from({ length: len }, (_, i) => fn(i));
}

export default function AssignmentPanel() {
  const [n, setN] = useState(DEFAULT_N);
  const [agents, setAgents] = useState([...DEFAULT_AGENTS]);
  const [tasks, setTasks] = useState([...DEFAULT_TASKS]);
  const [costMatrix, setCostMatrix] = useState(
    createArray(DEFAULT_N, (i) => createArray(DEFAULT_N, (j) => String(DEFAULT_COSTS[i][j])))
  );
  const [result, setResult] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const resultRef = useRef(null);

  function handleResize() {
    const newN = Math.max(1, parseInt(document.getElementById("assignN")?.value) || 1);
    setN(newN);
    setAgents((p) => createArray(newN, (i) => p[i] || `Ing. ${i + 1}`));
    setTasks((p) => createArray(newN, (i) => p[i] || `Módulo ${i + 1}`));
    setCostMatrix((p) => createArray(newN, (i) => createArray(newN, (j) => p[i]?.[j] || "")));
    setResult(null); setAnalysis(null); setError("");
  }

  function updateCost(i, j, v) {
    setCostMatrix((p) => { const n = p.map((r) => [...r]); n[i][j] = v; return n; });
  }

  function buildPayload() {
    return {
      agents, tasks,
      cost_matrix: costMatrix.map((row) => row.map((c) => (c === "" || c === null ? 0 : parseFloat(c)))),
    };
  }

  async function handleSolve() {
    setError(""); setAnalysis(null); setLoading(true);
    try { setResult(await solveAssignment(buildPayload())); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function handleAnalyze() {
    if (!result) return;
    setAnalyzing(true);
    try {
      const res = await analyzeAssignment({
        agents: result.agents,
        tasks: result.tasks,
        cost_matrix: result.original_costs,
        assignment: result.assignment,
        optimal_cost: result.optimal_cost,
      });
      setAnalysis(res.analysis);
    } catch (e) {
      setError("Error al obtener análisis: " + e.message);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleExportPdf() {
    if (!result) return;
    exportAssignmentPdf(result, analysis);
  }

  function renderStep(step, idx) {
    const showCover = "cover_rows" in step || "cover_cols" in step;
    const showMin = "min_uncovered" in step;
    return (
      <div key={idx} className="step-card">
        <div className="step-header">Paso {idx + 1}: {step.title}</div>
        <div className="matrix-scroll">
          <table className="matrix-table step-matrix">
            <thead>
              <tr>
                <th></th>
                {tasks.map((t, j) => <th key={j}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {step.matrix.map((row, i) => (
                <tr key={i}>
                  <td className="row-header">{agents[i]}</td>
                  {row.map((val, j) => (
                    <td key={j} className={
                      step.cover_cols?.includes(j) ? "cell-covered" :
                      step.cover_rows?.includes(i) ? "cell-covered" :
                      Math.abs(val) < 1e-9 ? "cell-zero" : ""
                    }>{val}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {showCover && (
          <div className="step-detail">
            Líneas: filas {step.cover_rows?.length ? step.cover_rows.join(", ") : "(ninguna)"}
            {" | "} columnas {step.cover_cols?.length ? step.cover_cols.join(", ") : "(ninguna)"}
            {" → "} Total: {(step.cover_rows?.length || 0) + (step.cover_cols?.length || 0)} de {n}
          </div>
        )}
        {showMin && step.min_uncovered > 0 && (
          <div className="step-detail">Valor mínimo no cubierto: <strong>{step.min_uncovered}</strong></div>
        )}
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Módulo de Asignación — Gestión de Talento</h2>

      <div className="dimensions">
        <label>Agentes / Tareas (n):
          <input id="assignN" type="number" min="1" max="20" defaultValue={DEFAULT_N} className="dim-input" />
        </label>
        <button onClick={handleResize} className="btn btn-secondary">Redimensionar</button>
      </div>

      <div className="tables-container">
        <div className="table-wrapper">
          <h3>Agentes (Ingenieros)</h3>
          <table className="data-table">
            <thead><tr><th>#</th><th>Nombre</th></tr></thead>
            <tbody>
              {createArray(n, (i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><input value={agents[i]}
                    onChange={(e) => { const a = [...agents]; a[i] = e.target.value; setAgents(a); }}
                    className="name-input" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-wrapper">
          <h3>Tareas (Módulos LLM)</h3>
          <table className="data-table">
            <thead><tr><th>#</th><th>Nombre</th></tr></thead>
            <tbody>
              {createArray(n, (j) => (
                <tr key={j}>
                  <td>{j + 1}</td>
                  <td><input value={tasks[j]}
                    onChange={(e) => { const t = [...tasks]; t[j] = e.target.value; setTasks(t); }}
                    className="name-input" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="matrix-section">
        <h3>Matriz de Tiempos (días)</h3>
        <div className="matrix-scroll">
          <table className="matrix-table">
            <thead>
              <tr><th>Agente \ Tarea</th>{tasks.map((t, j) => <th key={j}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {createArray(n, (i) => (
                <tr key={i}>
                  <td className="row-header">{agents[i]}</td>
                  {createArray(n, (j) => (
                    <td key={j}><input type="number" min="0" step="any"
                      value={costMatrix[i]?.[j] ?? ""}
                      onChange={(e) => updateCost(i, j, e.target.value)}
                      className="cost-input" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="actions">
        <button onClick={handleSolve} disabled={loading} className="btn btn-primary">
          {loading ? "Resolviendo..." : "Resolver Asignación (Método Húngaro)"}
        </button>
      </div>

      {error && <div className="error-msg">{error}</div>}

      {result && (
        <>
          <div className="result-card" ref={resultRef}>
            <h3> Asignación Óptima</h3>
            <div className="cost-summary" style={{ gridTemplateColumns: "1fr" }}>
              <div className="cost-box optimal">
                <span className="cost-label">Tiempo Total Mínimo</span>
                <span className="cost-value">{result.optimal_cost} días</span>
              </div>
            </div>

            <table className="data-table" style={{ marginTop: "0.75rem" }}>
              <thead>
                <tr><th>Ingeniero</th><th>Módulo LLM</th><th>Tiempo (días)</th></tr>
              </thead>
              <tbody>
                {result.assignment.map((a, i) => (
                  <tr key={i}>
                    <td>{a.agent}</td>
                    <td>{a.task}</td>
                    <td><strong>{a.cost}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="actions" style={{ marginTop: "1.5rem" }}>
              <button onClick={handleAnalyze} disabled={analyzing} className="btn btn-primary">
                {analyzing ? "Analizando..." : " Optimizar y Analizar con IA"}
              </button>
              <button onClick={handleExportPdf} className="btn btn-secondary">
                 Exportar PDF
              </button>
            </div>

            {analyzing && <div className="loading-bar">Conectando con Groq API...</div>}

            {analysis && (
              <div className="analysis-card">
                <h3> Análisis del COO — Inteligencia Artificial</h3>
                <div className="analysis-content">
                  {analysis.split("\n").map((line, i) => (
                    <p key={i}>{line || "\u00A0"}</p>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="result-card">
            <h3> Pasos del Método Húngaro</h3>
            <div className="iter-info">Total de iteraciones: {result.total_iterations}</div>
            {result.steps.map((step, idx) => renderStep(step, idx))}
          </div>
        </>
      )}
    </div>
  );
}
