import React, { useEffect, useState } from 'react';
import { Film, RefreshCw } from 'lucide-react';
import { coreRequest } from '../integration/core';

export const MediaPage: React.FC = () => {
  const [properties, setProperties] = useState<unknown[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true); setError('');
    try {
      const result = await coreRequest<{ properties?: unknown[]; items?: unknown[] }>({ path: '/portfolio/properties' });
      setProperties(Array.isArray(result) ? result : result.properties ?? result.items ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Media portfolio is unavailable.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { void refresh(); }, []);
  return <main className="space-y-4 pb-10" data-testid="media-operations-page">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-6">
      <div><div className="flex items-center gap-2"><Film className="h-5 w-5 text-blue-600"/><h1 className="text-xl font-bold">Media</h1></div><p className="mt-2 text-sm text-slate-600">Existing canonical Media and Digital Portfolio records from Nexus Core.</p></div>
      <button onClick={() => void refresh()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}/>Refresh</button>
    </header>
    {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div> : <section className="rounded-2xl border bg-white p-5" data-testid="media-properties">
      <h2 className="font-semibold">Media properties ({properties.length})</h2>
      {properties.length ? <pre className="mt-3 overflow-auto rounded-lg bg-slate-50 p-4 text-xs">{JSON.stringify(properties, null, 2)}</pre> : <p className="mt-3 text-sm text-slate-500">{busy ? 'Loading canonical properties…' : 'No properties returned by the canonical Media service.'}</p>}
    </section>}
    <p className="text-xs text-slate-500">The existing Creative Studio remains available in its original workspace with its existing assets and conversations.</p>
  </main>;
};
