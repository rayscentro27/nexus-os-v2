import { supabase } from './live';

export type CoreRequest = { method?: 'GET' | 'POST'; path: string; body?: unknown };

/** Browser calls are same-origin only; the short-lived Core assertion stays in the Netlify BFF. */
export async function coreRequest<T = unknown>(request: CoreRequest): Promise<T> {
  const client = supabase();
  if (!client) throw new Error('Primary Admin authentication is unavailable.');
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in to the primary Admin to continue.');
  const response = await fetch('/.netlify/functions/nexus-core-bridge', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...request, method: request.method ?? 'GET' }),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : `Core request failed (${response.status}).`);
  return result as T;
}
