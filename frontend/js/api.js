const API_BASE = '/api';

export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body = null, headers = {} } = options;

  const fetchOptions = {
    method,
    credentials: 'include',
    headers: { ...headers }
  };

  if (body instanceof FormData) {
    fetchOptions.body = body;
  } else if (body !== null && body !== undefined) {
    fetchOptions.headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, fetchOptions);
  let data = null;

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const message = (data && data.message) || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
