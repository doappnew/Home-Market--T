let token = localStorage.getItem('hm_token') || null;
export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem('hm_token', t) : localStorage.removeItem('hm_token');
};
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'erreur'), { status: res.status, data });
  return data;
}
