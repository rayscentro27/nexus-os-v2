import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, Plug, RefreshCw, ShieldCheck } from 'lucide-react';
import { coreRequest } from '../integration/core';

type View = { directory?: unknown; nous?: unknown };

export const NexusConnectPage: React.FC = () => {
  const [view, setView] = useState<View>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [authorization, setAuthorization] = useState<unknown>(null);
  const refresh = async () => {
    setBusy(true); setError('');
    try {
      const [directory, nous] = await Promise.all([
        coreRequest({ path: '/connect/directory' }),
        coreRequest({ path: '/connect/providers/nous/status' }),
      ]);
      setView({ directory, nous });
    } catch (e) { setError(e instanceof Error ? e.message : 'Nexus Connect is unavailable.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const startNous = async () => {
    setBusy(true); setError('');
    try {
      const result = await coreRequest({ method: 'POST', path: '/connect/providers/nous/authorization', body: {} });
      setAuthorization(result);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Nous authorization could not be started.'); }
    finally { setBusy(false); }
  };
  const status = view.nous as Record<string, unknown> | undefined;
  const authResult = authorization as Record<string, unknown> | null;
  let verifiedNousUrl: string | null = null;
  try {
    const candidate = new URL(String(authResult?.verification_url ?? ''));
    if (candidate.protocol === 'https:' && candidate.hostname === 'portal.nousresearch.com') verifiedNousUrl = candidate.toString();
  } catch { /* only the official Nous Portal host is linked */ }
  const providers = (view.directory as { providers?: unknown[]; connectors?: unknown[]; connections?: unknown[] } | undefined)?.connections
    ?? (view.directory as { providers?: unknown[]; connectors?: unknown[] } | undefined)?.providers
    ?? (view.directory as { connectors?: unknown[] } | undefined)?.connectors ?? [];
  return <main className="space-y-5 pb-10" data-testid="nexus-connect-page">
    <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
      <div><div className="flex items-center gap-2"><Plug className="h-5 w-5 text-blue-600"/><h1 className="text-xl font-bold text-slate-900">Nexus Connect</h1></div>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Authorize a provider through Nexus Core. Account identity, subscription evidence, capabilities, and departmental grants are shown as separate facts.</p></div>
      <button onClick={() => void refresh()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}/>Refresh</button>
    </header>
    <section className="grid gap-4 lg:grid-cols-2">
      <article className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-600"/><h2 className="font-semibold">Nous Research</h2></div>
        <p className="mt-2 text-sm text-slate-600">Uses the existing Hermes Nous Portal flow. Starting authorization invokes the approved Hermes mechanism on Nexus Core; no password is entered or stored here.</p>
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm" data-testid="nous-connection-state">
          <div className="font-semibold">Authorization: {String(status?.authorization_state ?? 'Checking')}</div>
          <div className="mt-1 text-slate-600">Account: {String(status?.account_identity ?? 'Not verified')}</div>
          <div className="mt-1 text-slate-600">Subscription evidence: {Boolean(status?.subscription_entitlements) ? 'Available from provider verification' : 'Not verified'}</div>
          <div className="mt-1 text-slate-600">Capabilities: {Array.isArray(status?.capabilities) ? status.capabilities.join(', ') : 'Awaiting connection verification'}</div>
        </div>
        <button data-testid="nous-authorize" onClick={() => void startNous()} disabled={busy || status?.authorization_state === 'PORTAL_SESSION_PRESENT'} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{status?.authorization_state === 'PORTAL_SESSION_PRESENT' ? 'Account already connected' : 'Start Nous authorization'}</button>
        {authorization !== null && <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm" data-testid="nous-authorization-result">
          <div className="font-semibold">{String(authResult?.state ?? 'Authorization started')}</div>
          {verifiedNousUrl && <a href={verifiedNousUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-blue-700 underline">Open Nous Portal authorization</a>}
          {typeof authResult?.user_code === 'string' && <p className="mt-2">Enter code: <code className="rounded bg-white px-2 py-1 font-bold tracking-wider">{authResult.user_code}</code></p>}
          {typeof authResult?.detail === 'string' && <p className="mt-2 text-slate-600">{authResult.detail}</p>}
        </div>}
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-blue-600"/><h2 className="font-semibold">Provider directory</h2></div>
        <p className="mt-2 text-sm text-slate-600">Live provider catalog served by Nexus Core.</p>
        <div className="mt-4 max-h-80 overflow-auto rounded-xl bg-slate-50 p-3" data-testid="connect-provider-directory">
          {providers.length ? <pre className="whitespace-pre-wrap text-xs text-slate-700">{JSON.stringify(providers, null, 2)}</pre> : <p className="text-sm text-slate-500">{view.directory ? 'No provider entries returned.' : 'Loading provider catalog…'}</p>}
        </div>
      </article>
    </section>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><CircleAlert className="mr-2 inline h-4 w-4"/>{error}</div>}
    <p className="flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 className="h-4 w-4"/>Existing Kaggle and Colab grants remain in place and are not reauthorized here.</p>
  </main>;
};
