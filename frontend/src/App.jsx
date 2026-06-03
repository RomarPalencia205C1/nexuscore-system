import { useState } from "react";
import "./App.css";
import TransportPanel from "./components/TransportPanel";
import AssignmentPanel from "./components/AssignmentPanel";

const TABS = [
  { id: "transport", label: "Transporte" },
  { id: "assignment", label: "Asignación" },
];

export default function App() {
  const [tab, setTab] = useState("transport");

  return (
    <div className="app">
      <header className="header">
        <h1>⚡ NEXUSCORE SYSTEMS</h1>
        <p className="subtitle">Plataforma de Optimización Logística</p>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab-btn ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.id === "transport" ? " Cadena de Suministro" : " Gestión de Talento"}
            <span className="tab-label">{t.label}</span>
          </button>
        ))}
      </nav>

      <main className="main">
        {tab === "transport" ? <TransportPanel /> : <AssignmentPanel />}
      </main>

      <footer className="footer">
        <p>NEXUSCORE SYSTEMS &copy; {new Date().getFullYear()} — Todos los derechos reservados</p>
      </footer>
    </div>
  );
}
