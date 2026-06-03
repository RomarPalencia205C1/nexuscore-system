import { useState, useMemo, useRef } from "react";
import { balanceTransport, solveTransport, analyzeTransport } from "../api";
import { exportTransportPdf } from "../utils/exportPdf";

const DEFAULT_M = 3;
const DEFAULT_N = 4;
const DEFAULT_COSTS = [
  [10, 20, 5, 11],
  [13, 9, 12, 8],
  [4, 15, 7, 9],
];

function createArray(len, fn) {
  return Array.from({ length: len }, (_, i) => fn(i));
}

export default function TransportPanel() {
  const [m, setM] = useState(DEFAULT_M);
  const [n, setN] = useState(DEFAULT_N);
  const [origins, setOrigins] = useState(
    createArray(DEFAULT_M, (i) => `Planta ${i + 1}`)
  );
  const [destinations, setDestinations] = useState(
    createArray(DEFAULT_N, (i) => `DC ${i + 1}`)
  );
  const [supplies, setSupplies] = useState(
    createArray(DEFAULT_M, (i) => [250, 400, 350][i])
  );
  const [demands, setDemands] = useState(
    createArray(DEFAULT_N, (i) => [200, 300, 250, 250][i])
  );
  const [costMatrix, setCostMatrix] = useState(
    createArray(DEFAULT_M, (i) =>
      createArray(DEFAULT_N, (j) => String(DEFAULT_COSTS[i][j]))
    )
  );
  const [balanceResult, setBalanceResult] = useState(null);
  const [solveResult, setSolveResult] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const resultRef = useRef(null);

  const totalSupply = useMemo(
    () => supplies.reduce((a, b) => a + (parseFloat(b) || 0), 0), [supplies]
  );
  const totalDemand = useMemo(
    () => demands.reduce((a, b) => a + (parseFloat(b) || 0), 0), [demands]
  );
  const isBalanced = Math.abs(totalSupply - totalDemand) < 1e-9;

  function handleResize() {
    const newM = Math.max(1, parseInt(document.getElementById("mInput")?.value) || 1);
    const newN = Math.max(1, parseInt(document.getElementById("nInput")?.value) || 1);
    setM(newM); setN(newN);
    setOrigins((p) => createArray(newM, (i) => p[i] || `Planta ${i + 1}`));
    setDestinations((p) => createArray(newN, (i) => p[i] || `DC ${i + 1}`));
    setSupplies((p) => createArray(newM, (i) => p[i] || ""));
    setDemands((p) => createArray(newN, (i) => p[i] || ""));
    setCostMatrix((p) => createArray(newM, (i) => createArray(newN, (j) => p[i]?.[j] || "")));
    setBalanceResult(null); setSolveResult(null); setAnalysis(null); setError("");
  }

  function updateSupply(i, v) { setSupplies((p) => { const n = [...p]; n[i] = v; return n; }); }
  function updateDemand(j, v) { setDemands((p) => { const n = [...p]; n[j] = v; return n; }); }
  function updateCost(i, j, v) { setCostMatrix((p) => { const n = p.map(r => [...r]); n[i][j] = v; return n; }); }

  function buildPayload() {
    return {
      origins, destinations,
      supplies: supplies.map((s) => parseFloat(s) || 0),
      demands: demands.map((d) => parseFloat(d) || 0),
      cost_matrix: costMatrix.map((row) => row.map((c) => (c === "" || c === null ? 0 : parseFloat(c)))),
    };
  }

  async function handleBalance() {
    setError(""); setSolveResult(null); setAnalysis(null); setLoading(true);
    try { setBalanceResult(await balanceTransport(buildPayload())); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function handleSolve() {
    setError(""); setAnalysis(null); setLoading(true);
    try { setSolveResult(await solveTransport(buildPayload())); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function handleAnalyze() {
    if (!solveResult) return;
    setAnalyzing(true);
    try {
      const res = await analyzeTransport({
        origins: solveResult.origins,
        destinations: solveResult.destinations,
        supplies: solveResult.supplies,
        demands: solveResult.demands,
        cost_matrix: solveResult.cost_matrix,
        initial_allocation: solveResult.initial_allocation,
        optimal_allocation: solveResult.optimal_allocation,
        initial_cost: solveResult.initial_cost,
        optimal_cost: solveResult.optimal_cost,
        iterations: solveResult.total_iterations,
      });
      setAnalysis(res.analysis);
    } catch (e) {
      setError("Error al obtener análisis: " + e.message);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleExportPdf() {
    if (!solveResult) return;
    exportTransportPdf(solveResult, analysis);
  }

  function renderAllocationTable(alloc, label, totalCost) {
    const ol = solveResult?.origins || origins;
    const dl = solveResult?.destinations || destinations;
    return (
      <div className="solution-section">
        <h4>{label} — <span className="cost-value">{totalCost}</span></h4>
        <div className="matrix-scroll">
          <table className="matrix-table solution-table">
            <thead>
              <tr>
                <th>Origen \ Destino</th>
                {dl.map((d, j) => <th key={j}>{d}</th>)}
                <th>Oferta</th>
              </tr>
            </thead>
            <tbody>
              {alloc.map((row, i) => (
                <tr key={i}>
                  <td className="row-header">{ol[i]}</td>
                  {row.map((cell, j) => (
                    <td key={j} className={cell ? "cell-alloc" : "cell-empty"}>
                      {cell ? (
                        <span className="cell-content">
                          <span className="cell-amount">{cell.amount}</span>
                          <span className="cell-cost">c={cell.cost} | ${cell.total}</span>
                        </span>
                      ) : <span className="cell-dash">—</span>}
                    </td>
                  ))}
                  <td className="row-total">{solveResult.supplies[i]}</td>
                </tr>
              ))}
              <tr className="total-row">
                <td><strong>Demanda</strong></td>
                {solveResult.demands.map((d, j) => <td key={j}><strong>{d}</strong></td>)}
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Módulo de Transporte — Cadena de Suministro</h2>

      <div className="dimensions">
        <label>Orígenes (m):
          <input id="mInput" type="number" min="1" max="20" defaultValue={DEFAULT_M} className="dim-input" />
        </label>
        <label>Destinos (n):
          <input id="nInput" type="number" min="1" max="20" defaultValue={DEFAULT_N} className="dim-input" />
        </label>
        <button onClick={handleResize} className="btn btn-secondary">Redimensionar</button>
      </div>

      <div className="tables-container">
        <div className="table-wrapper">
          <h3>Orígenes y Ofertas</h3>
          <table className="data-table">
            <thead><tr><th>Origen</th><th>Oferta</th></tr></thead>
            <tbody>
              {createArray(m, (i) => (
                <tr key={i}>
                  <td><input value={origins[i]} onChange={(e) => { const n = [...origins]; n[i] = e.target.value; setOrigins(n); }} className="name-input" /></td>
                  <td><input type="number" min="0" step="any" value={supplies[i]} onChange={(e) => updateSupply(i, e.target.value)} className="value-input" /></td>
                </tr>
              ))}
              <tr className="total-row">
                <td><strong>Total Oferta</strong></td>
                <td><strong>{totalSupply.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="table-wrapper">
          <h3>Destinos y Demandas</h3>
          <table className="data-table">
            <thead><tr><th>Destino</th><th>Demanda</th></tr></thead>
            <tbody>
              {createArray(n, (j) => (
                <tr key={j}>
                  <td><input value={destinations[j]} onChange={(e) => { const n = [...destinations]; n[j] = e.target.value; setDestinations(n); }} className="name-input" /></td>
                  <td><input type="number" min="0" step="any" value={demands[j]} onChange={(e) => updateDemand(j, e.target.value)} className="value-input" /></td>
                </tr>
              ))}
              <tr className="total-row">
                <td><strong>Total Demanda</strong></td>
                <td><strong>{totalDemand.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className={`balance-badge ${isBalanced ? "balanced" : "unbalanced"}`}>
        {isBalanced ? "✓ Problema Balanceado"
          : `✗ Desbalanceado: ${(totalSupply - totalDemand).toFixed(2)} de diferencia`}
        {!isBalanced && <span className="hint">(Se agregará origen/destino ficticio con costo cero)</span>}
      </div>

      <div className="matrix-section">
        <h3>Matriz de Costos Unitarios</h3>
        <div className="matrix-scroll">
          <table className="matrix-table">
            <thead><tr><th>Origen \ Destino</th>{createArray(n, (j) => <th key={j}>{destinations[j]}</th>)}</tr></thead>
            <tbody>
              {createArray(m, (i) => (
                <tr key={i}>
                  <td className="row-header">{origins[i]}</td>
                  {createArray(n, (j) => (
                    <td key={j}><input type="number" min="0" step="any" value={costMatrix[i]?.[j] ?? ""}
                      onChange={(e) => updateCost(i, j, e.target.value)} className="cost-input" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!isBalanced && <div className="dummy-preview">
        <h4>Vista previa del balanceo:</h4>
        {totalSupply > totalDemand
          ? <p> Se agregará <strong>destino ficticio</strong> con demanda de <strong>{(totalSupply - totalDemand).toFixed(2)}</strong> y costo 0.</p>
          : <p> Se agregará <strong>origen ficticio</strong> con oferta de <strong>{(totalDemand - totalSupply).toFixed(2)}</strong> y costo 0.</p>}
      </div>}

      <div className="actions">
        <button onClick={handleBalance} disabled={loading} className="btn btn-secondary">
          {loading ? "Procesando..." : "Balancear Problema"}
        </button>
        <button onClick={handleSolve} disabled={loading} className="btn btn-primary">
          {loading ? "Resolviendo..." : "Resolver Transporte (VAM + MODI)"}
        </button>
      </div>

      {error && <div className="error-msg">{error}</div>}

      {balanceResult && <div className="result-card">
        <h3> Resultado del Balanceo</h3>
        <div className="result-grid">
          <div>
            <h4>Orígenes ({balanceResult.origins.length})</h4>
            <ul>{balanceResult.origins.map((o, i) => (
              <li key={i}>{o} — Oferta: {balanceResult.supplies[i]}{o === "Ficticio" && <span className="tag">FICTICIO</span>}</li>
            ))}</ul>
          </div>
          <div>
            <h4>Destinos ({balanceResult.destinations.length})</h4>
            <ul>{balanceResult.destinations.map((d, i) => (
              <li key={i}>{d} — Demanda: {balanceResult.demands[i]}{d === "Ficticio" && <span className="tag">FICTICIO</span>}</li>
            ))}</ul>
          </div>
        </div>
      </div>}

      {solveResult && <div className="result-card" ref={resultRef}>
        <h3> Solución del Problema de Transporte</h3>
        <div className="cost-summary">
          <div className="cost-box initial">
            <span className="cost-label">Costo Inicial (VAM)</span>
            <span className="cost-value">{solveResult.initial_cost}</span>
          </div>
          <div className="cost-box optimal">
            <span className="cost-label">Costo Óptimo (MODI)</span>
            <span className="cost-value">{solveResult.optimal_cost}</span>
          </div>
          <div className="cost-box improvement">
            <span className="cost-label">Mejora</span>
            <span className="cost-value">
              {(solveResult.initial_cost - solveResult.optimal_cost).toFixed(2)} ({((1 - solveResult.optimal_cost / solveResult.initial_cost) * 100).toFixed(1)}%)
            </span>
          </div>
        </div>
        <div className="iter-info">Iteraciones MODI: {solveResult.total_iterations}</div>
        {renderAllocationTable(solveResult.initial_allocation, "Solución Inicial — Método de Vogel (VAM)", solveResult.initial_cost)}
        {renderAllocationTable(solveResult.optimal_allocation, "Solución Óptima — Método MODI", solveResult.optimal_cost)}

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
      </div>}
    </div>
  );
}
