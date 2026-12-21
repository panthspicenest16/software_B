const BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getProducts: () => request("/api/products"),
  createProduct: (body) => request("/api/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id, body) => request(`/api/products/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  adjustStock: (id, delta) => request(`/api/products/${id}/stock`, { method: "PATCH", body: JSON.stringify({ delta }) }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: "DELETE" }),

  createSale: (body) => request("/api/sales", { method: "POST", body: JSON.stringify(body) }),
  getReport: (start, end) => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    return request(`/api/sales/report?${params.toString()}`);
  },
  deleteSale: (id) => request(`/api/sales/${id}`, { method: "DELETE" }),

  getExpenses: (start, end) => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    return request(`/api/expenses${qs ? `?${qs}` : ""}`);
  },
  createExpense: (body) => request("/api/expenses", { method: "POST", body: JSON.stringify(body) }),
  deleteExpense: (id) => request(`/api/expenses/${id}`, { method: "DELETE" }),
};
