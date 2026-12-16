let csrfToken;

async function readResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new Error(body?.erreur || body?.error || `Erreur HTTP ${response.status}`);
  }
  return body;
}

async function getCsrfToken() {
  const body = await readResponse(await fetch('/auth/csrf', {
    credentials: 'include',
    cache: 'no-store'
  }));
  if (!body?.csrfToken) {
    throw new Error('Le serveur n’a pas fourni de jeton CSRF.');
  }
  csrfToken = body.csrfToken;
  return csrfToken;
}

export async function api(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  const init = {
    ...options,
    method,
    headers,
    credentials: 'include'
  };

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('X-CSRF-Token', await getCsrfToken());
    if (init.body && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
  }

  return readResponse(await fetch(path, init));
}

export function jsonBody(value) {
  return JSON.stringify(value);
}
