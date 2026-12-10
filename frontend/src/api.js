const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
export const TOKEN_KEY = 'psycheai-access-token';

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let payload = {};
  try { payload = await response.json(); } catch { /* Keep an empty payload for non-JSON responses. */ }
  if (!response.ok) throw new Error(payload.detail || `Request failed (${response.status}).`);
  return payload;
}

