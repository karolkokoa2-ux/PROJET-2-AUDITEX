const TOKEN_KEY = 'auditex_token';
const BOUTIQUE_KEY = 'auditex_boutique_id';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getActiveBoutiqueId() {
  return localStorage.getItem(BOUTIQUE_KEY);
}

export function setActiveBoutiqueId(id) {
  if (id) localStorage.setItem(BOUTIQUE_KEY, String(id));
  else localStorage.removeItem(BOUTIQUE_KEY);
}

export async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const bId = getActiveBoutiqueId();
  if (bId) headers['X-Boutique-Id'] = bId;

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...options,
    headers,
    body: isFormData || options.body === undefined || typeof options.body === 'string'
      ? options.body
      : JSON.stringify(options.body),
  });

  if (res.status === 401 && !url.includes('/auth/login')) {
    setToken(null);
    window.dispatchEvent(new Event('auth:unauthorized'));
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errMsg = `Erreur serveur (${res.status})`;
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (data?.error) errMsg = data.error;
    }
    throw new Error(errMsg);
  }

  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}

export async function apiDownload(url, fallbackFilename) {
  const res = await apiFetch(url, { method: 'GET' });
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(disp);
  const filename = match ? match[1] : fallbackFilename;

  const a = document.createElement('a');
  const objectUrl = URL.createObjectURL(blob);
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
