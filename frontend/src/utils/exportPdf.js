import jsPDF from "jspdf";
import "jspdf-autotable";

const COLORS = {
  primary: [56, 189, 248],
  text: [241, 245, 249],
  muted: [148, 163, 184],
  dark: [15, 23, 42],
  border: [51, 65, 85],
  green: [74, 222, 128],
};

function addLetterhead(doc) {
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.primary);
  doc.text("NEXUSCORE SYSTEMS", doc.internal.pageSize.getWidth() / 2, 20, {
    align: "center",
  });
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Plataforma de Optimizacion Logistica", doc.internal.pageSize.getWidth() / 2, 27, {
    align: "center",
  });
  doc.setDrawColor(...COLORS.border);
  doc.line(15, 32, doc.internal.pageSize.getWidth() - 15, 32);
}

function addFooter(doc) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `NexusCore Systems — Página ${i} de ${pageCount}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 10,
      { align: "center" }
    );
  }
}

export function exportTransportPdf(result, analysis) {
  const doc = new jsPDF("l", "mm", "a4");
  const pw = doc.internal.pageSize.getWidth();

  addLetterhead(doc);

  let y = 45;
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.text);
  doc.text("Informe de Optimización — Transporte", 15, y);
  y += 10;

  // Supply/Demand table
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Ofertas y Demandas:", 15, y);
  y += 5;

  const sdData = [];
  const maxLen = Math.max(result.origins.length, result.destinations.length);
  for (let i = 0; i < maxLen; i++) {
    sdData.push([
      result.origins[i] || "",
      result.supplies[i] ?? "",
      result.destinations[i] || "",
      result.demands[i] ?? "",
    ]);
  }
  sdData.push([
    "TOTAL",
    result.supplies.reduce((a, b) => a + b, 0),
    "TOTAL",
    result.demands.reduce((a, b) => a + b, 0),
  ]);

  doc.autoTable({
    startY: y,
    head: [["Origen", "Oferta", "Destino", "Demanda"]],
    body: sdData,
    theme: "grid",
    styles: {
      fontSize: 8,
      textColor: COLORS.text,
      fillColor: COLORS.dark,
      lineColor: COLORS.border,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: COLORS.primary,
      fontStyle: "bold",
    },
    footStyles: { fillColor: [30, 41, 59] },
  });
  y = doc.lastAutoTable.finalY + 10;

  // Cost matrix
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Matriz de Costos Unitarios:", 15, y);
  y += 5;

  const costHeaders = ["Origen \\ Destino", ...result.destinations];
  const costBody = result.cost_matrix.map((row, i) => [
    result.origins[i],
    ...row,
  ]);

  doc.autoTable({
    startY: y,
    head: [costHeaders],
    body: costBody,
    theme: "grid",
    styles: {
      fontSize: 7,
      textColor: COLORS.text,
      fillColor: COLORS.dark,
      lineColor: COLORS.border,
      halign: "center",
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: COLORS.primary,
      fontStyle: "bold",
    },
  });
  y = doc.lastAutoTable.finalY + 10;

  function addAllocationTable(title, alloc, label, costLabel) {
    if (y > 160) {
      doc.addPage();
      y = 20;
      addLetterhead(doc);
      y = 40;
    }

    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    doc.text(`${title} — ${costLabel}: ${label}`, 15, y);
    y += 5;

    const headers = ["Origen \\ Destino", ...result.destinations, "Oferta"];
    const body = alloc.map((row, i) => [
      result.origins[i],
      ...row.map((c) => (c ? c.amount : "-")),
      result.supplies[i],
    ]);
    body.push([
      "Demanda",
      ...result.demands.map((d) => d),
      "",
    ]);

    doc.autoTable({
      startY: y,
      head: [headers],
      body,
      theme: "grid",
      styles: {
        fontSize: 7,
        textColor: COLORS.text,
        fillColor: COLORS.dark,
        lineColor: COLORS.border,
        halign: "center",
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: COLORS.primary,
        fontStyle: "bold",
      },
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  addAllocationTable(
    "Solucion Inicial (VAM)",
    result.initial_allocation,
    result.initial_cost,
    "Costo Inicial"
  );
  addAllocationTable(
    "Solucion Optima (MODI)",
    result.optimal_allocation,
    result.optimal_cost,
    "Costo Optimo"
  );

  // Cost summary
  const improvement = result.initial_cost - result.optimal_cost;
  const improvementPct = (
    (improvement / result.initial_cost) * 100
  ).toFixed(1);
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.green);
  doc.text(
    `Mejora: $${improvement.toFixed(2)} (${improvementPct}%) | Iteraciones MODI: ${result.total_iterations}`,
    15,
    y
  );
  y += 15;

  // AI Analysis
  if (analysis) {
    doc.addPage();
    addLetterhead(doc);
    doc.setFontSize(14);
    doc.setTextColor(...COLORS.primary);
    doc.text("Análisis de IA — Dirección de Operaciones", 15, 45);

    doc.setFontSize(9);
    doc.setTextColor(...COLORS.text);
    const lines = doc.splitTextToSize(analysis, pw - 30);
    let ty = 55;
    for (const line of lines) {
      if (ty > 285) {
        doc.addPage();
        ty = 20;
      }
      doc.text(line, 15, ty);
      ty += 4.5;
    }
  }

  addFooter(doc);
  doc.save("NexusCore_Informe_Transporte.pdf");
}

export function exportAssignmentPdf(result, analysis) {
  const doc = new jsPDF("p", "mm", "a4");
  const pw = doc.internal.pageSize.getWidth();

  addLetterhead(doc);

  let y = 45;
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.text);
  doc.text("Informe de Optimización — Asignación", 15, y);
  y += 10;

  // Agents & Tasks
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Agentes y Tareas:", 15, y);
  y += 5;

  const aData = result.agents.map((a, i) => [a, result.tasks[i] || ""]);
  doc.autoTable({
    startY: y,
    head: [["Ingeniero", "Módulo LLM"]],
    body: aData,
    theme: "grid",
    styles: {
      fontSize: 8,
      textColor: COLORS.text,
      fillColor: COLORS.dark,
      lineColor: COLORS.border,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: COLORS.primary,
      fontStyle: "bold",
    },
  });
  y = doc.lastAutoTable.finalY + 10;

  // Cost matrix
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Matriz de Tiempos (días):", 15, y);
  y += 5;

  const costHeaders = ["Agente \\ Tarea", ...result.tasks];
  const costBody = result.original_costs.map((row, i) => [
    result.agents[i],
    ...row,
  ]);
  doc.autoTable({
    startY: y,
    head: [costHeaders],
    body: costBody,
    theme: "grid",
    styles: {
      fontSize: 7,
      textColor: COLORS.text,
      fillColor: COLORS.dark,
      lineColor: COLORS.border,
      halign: "center",
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: COLORS.primary,
      fontStyle: "bold",
    },
  });
  y = doc.lastAutoTable.finalY + 10;

  // Assignment
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.muted);
  doc.text("Asignación Óptima:", 15, y);
  y += 5;

  const assignData = result.assignment.map((a) => [a.agent, a.task, a.cost]);
  doc.autoTable({
    startY: y,
    head: [["Ingeniero", "Módulo LLM", "Tiempo (días)"]],
    body: assignData,
    theme: "grid",
    styles: {
      fontSize: 8,
      textColor: COLORS.text,
      fillColor: COLORS.dark,
      lineColor: COLORS.border,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: COLORS.primary,
      fontStyle: "bold",
    },
  });
  y = doc.lastAutoTable.finalY + 10;

  doc.setFontSize(11);
  doc.setTextColor(...COLORS.green);
  doc.text(`Tiempo Total Mínimo: ${result.optimal_cost} días`, 15, y);
  y += 15;

  // AI Analysis
  if (analysis) {
    doc.addPage();
    addLetterhead(doc);
    doc.setFontSize(14);
    doc.setTextColor(...COLORS.primary);
    doc.text("Análisis de IA — Dirección de Operaciones", 15, 45);

    doc.setFontSize(9);
    doc.setTextColor(...COLORS.text);
    const lines = doc.splitTextToSize(analysis, pw - 30);
    let ty = 55;
    for (const line of lines) {
      if (ty > 285) {
        doc.addPage();
        ty = 20;
      }
      doc.text(line, 15, ty);
      ty += 4.5;
    }
  }

  addFooter(doc);
  doc.save("NexusCore_Informe_Asignacion.pdf");
}
