const API_BASE = "http://localhost:8000";

async function request(method, path, data) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error en la solicitud");
  }
  return res.json();
}

export function balanceTransport(data) {
  return request("POST", "/api/transport/balance", data);
}

export function solveTransport(data) {
  return request("POST", "/api/transport/solve", data);
}

export function balanceAssignment(data) {
  return request("POST", "/api/assignment/balance", data);
}

export function solveAssignment(data) {
  return request("POST", "/api/assignment/solve", data);
}

export function analyzeTransport(data) {
  return request("POST", "/api/analyze/transport", data);
}

export function analyzeAssignment(data) {
  return request("POST", "/api/analyze/assignment", data);
}
