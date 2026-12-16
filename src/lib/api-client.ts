export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (res.status === 401 && typeof window !== 'undefined' && !url.includes('/api/auth/login')) {
    window.location.href = '/login';
    throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Error al completar la solicitud (HTTP ${res.status}).`);
  }
  return data;
}
