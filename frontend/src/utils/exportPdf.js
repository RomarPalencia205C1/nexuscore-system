import jsPDF from "jspdf";
import { autoTable as autoTableFn } from "jspdf-autotable";

const COLORS = {
  primary: [0, 90, 190],
  text: [30, 30, 30],
  muted: [80, 85, 95],
  tableBg: [248, 249, 252],
  border: [200, 205, 215],
  green: [0, 130, 70],
  headerBg: [30, 45, 65],
};

function pw(doc) {
  return doc.internal.pageSize.getWidth();
}

function ph(doc) {
  return doc.internal.pageSize.getHeight();
}

function addLetterhead(doc) {
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.primary);
  doc.text("NEXUSCORE SYSTEMS", pw(doc) / 2, 20, { align: "center" });
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Plataforma de Optimizacion Logistica", pw(doc) / 2, 27, { align: "center" });
  doc.setDrawColor(...COLORS.border);
  doc.line(15, 32, pw(doc) - 15, 32);
}

function addFooter(doc) {
  const n = doc.internal.pages.length - 1;
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(`NexusCore Systems — Pagina ${i} de ${n}`, pw(doc) / 2, ph(doc) - 10, { align: "center" });
  }
}

function makeTable(doc, opts) {
  autoTableFn(doc, {
    theme: "grid",
    styles: {
      fontSize: 7,
      textColor: COLORS.text,
      fillColor: COLORS.tableBg,
      lineColor: COLORS.border,
      halign: "center",
    },
    headStyles: {
      fillColor: COLORS.headerBg,
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    ...opts,
  });
}

export function exportTransportPdf(result, analysis) {
  try {
    const doc = new jsPDF({ orientation: "l", unit: "mm", format: "a4" });
    addLetterhead(doc);

    let y = 45;
    doc.setFontSize(14);
    doc.setTextColor(...COLORS.text);
    doc.text("Informe de Optimizacion - Transporte", 15, y);
    y += 10;

    // Supply / Demand
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text("Ofertas y Demandas:", 15, y);
    y += 5;

    const sdData = [];
    const maxLen = Math.max(result.origins.length, result.destinations.length);
    for (let i = 0; i < maxLen; i++) {
      sdData.push([result.origins[i] || "", result.supplies[i] ?? "", result.destinations[i] || "", result.demands[i] ?? ""]);
    }
    sdData.push(["TOTAL", result.supplies.reduce((a, b) => a + b, 0), "TOTAL", result.demands.reduce((a, b) => a + b, 0)]);

    makeTable(doc, {
      startY: y,
      head: [["Origen", "Oferta", "Destino", "Demanda"]],
      body: sdData,
      styles: { fontSize: 8 },
    });
    y = doc.lastAutoTable.finalY + 10;

    // Cost matrix
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text("Matriz de Costos Unitarios:", 15, y);
    y += 5;

    makeTable(doc, {
      startY: y,
      head: [["Origen \\ Destino", ...result.destinations]],
      body: result.cost_matrix.map((row, i) => [result.origins[i], ...row]),
    });
    y = doc.lastAutoTable.finalY + 10;

    // Allocation tables
    function addAlloc(title, alloc, cost) {
      if (y > 160) { doc.addPage(); y = 20; addLetterhead(doc); y = 40; }
      doc.setFontSize(10);
      doc.setTextColor(...COLORS.muted);
      doc.text(`${title}: ${cost}`, 15, y);
      y += 5;

      const body = alloc.map((row, i) => [
        result.origins[i],
        ...row.map((c) => (c ? c.amount : "-")),
        result.supplies[i],
      ]);
      body.push(["Demanda", ...result.demands.map((d) => d), ""]);

      makeTable(doc, {
        startY: y,
        head: [["Origen \\ Destino", ...result.destinations, "Oferta"]],
        body,
      });
      y = doc.lastAutoTable.finalY + 10;
    }

    addAlloc("Solucion Inicial (VAM)", result.initial_allocation, result.initial_cost);
    addAlloc("Solucion Optima (MODI)", result.optimal_allocation, result.optimal_cost);

    const improvement = result.initial_cost - result.optimal_cost;
    const pct = ((improvement / result.initial_cost) * 100).toFixed(1);
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.green);
    doc.text(`Mejora: $${improvement.toFixed(2)} (${pct}%) | Iteraciones MODI: ${result.total_iterations}`, 15, y);
    y += 15;

    if (analysis) {
      doc.addPage();
      addLetterhead(doc);
      doc.setFontSize(14);
      doc.setTextColor(...COLORS.primary);
      doc.text("Analisis de IA - Direccion de Operaciones", 15, 45);
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.text);
      const lines = doc.splitTextToSize(analysis, pw(doc) - 30);
      let ty = 55;
      for (const line of lines) {
        if (ty > 285) { doc.addPage(); ty = 20; }
        doc.text(line, 15, ty);
        ty += 4.5;
      }
    }

    addFooter(doc);
    doc.save("NexusCore_Informe_Transporte.pdf");
  } catch (err) {
    console.error("PDF Transport error:", err);
    alert("Error al generar PDF: " + err.message);
  }
}

export function exportAssignmentPdf(result, analysis) {
  try {
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    addLetterhead(doc);

    let y = 45;
    doc.setFontSize(14);
    doc.setTextColor(...COLORS.text);
    doc.text("Informe de Optimizacion - Asignacion", 15, y);
    y += 10;

    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text("Agentes y Tareas:", 15, y);
    y += 5;

    makeTable(doc, {
      startY: y,
      head: [["Ingeniero", "Modulo LLM"]],
      body: result.agents.map((a, i) => [a, result.tasks[i] || ""]),
      styles: { fontSize: 8 },
    });
    y = doc.lastAutoTable.finalY + 10;

    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text("Matriz de Tiempos (dias):", 15, y);
    y += 5;

    makeTable(doc, {
      startY: y,
      head: [["Agente \\ Tarea", ...result.tasks]],
      body: result.original_costs.map((row, i) => [result.agents[i], ...row]),
    });
    y = doc.lastAutoTable.finalY + 10;

    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text("Asignacion Optima:", 15, y);
    y += 5;

    makeTable(doc, {
      startY: y,
      head: [["Ingeniero", "Modulo LLM", "Tiempo (dias)"]],
      body: result.assignment.map((a) => [a.agent, a.task, a.cost]),
      styles: { fontSize: 8 },
    });
    y = doc.lastAutoTable.finalY + 10;

    doc.setFontSize(11);
    doc.setTextColor(...COLORS.green);
    doc.text(`Tiempo Total Minimo: ${result.optimal_cost} dias`, 15, y);
    y += 15;

    if (analysis) {
      doc.addPage();
      addLetterhead(doc);
      doc.setFontSize(14);
      doc.setTextColor(...COLORS.primary);
      doc.text("Analisis de IA - Direccion de Operaciones", 15, 45);
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.text);
      const lines = doc.splitTextToSize(analysis, pw(doc) - 30);
      let ty = 55;
      for (const line of lines) {
        if (ty > 285) { doc.addPage(); ty = 20; }
        doc.text(line, 15, ty);
        ty += 4.5;
      }
    }

    addFooter(doc);
    doc.save("NexusCore_Informe_Asignacion.pdf");
  } catch (err) {
    console.error("PDF Assignment error:", err);
    alert("Error al generar PDF: " + err.message);
  }
}
