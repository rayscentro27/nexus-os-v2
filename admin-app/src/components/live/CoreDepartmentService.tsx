import React, { useEffect, useState } from 'react';
import { coreRequest } from '../../integration/core';
import type { PageId } from '../../types';

const SERVICE: Partial<Record<PageId, { label: string; paths: string[] }>> = {
  nova: { label: 'Nova executive service', paths: ['/nova/chat/sessions'] },
  research: { label: 'Research programs', paths: ['/research/programs', '/research/search/providers'] },
  finance: { label: 'Finance operating records', paths: ['/finance/reports?limit=20', '/finance/goals'] },
  'trading-engine': { label: 'Trading desk', paths: ['/trading/desk', '/trading/risk/policy'] },
  'business-hub': { label: 'Commerce operating service', paths: ['/commerce/overview', '/commerce/inbox'] },
  systems: { label: 'Systems operations', paths: ['/systems/overview', '/systems/resources'] },
};

export const CoreDepartmentService: React.FC<{ page: PageId }> = ({ page }) => {
  const config = SERVICE[page];
  const [records, setRecords] = useState<Record<string, unknown>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (!config) return;
    setBusy(true); setError('');
    const outcomes = await Promise.all(config.paths.map(async path => {
      try { return [path, await coreRequest({ path })] as const; }
      catch (e) { return [path, { error: e instanceof Error ? e.message : 'Service unavailable' }] as const; }
    }));
    setRecords(Object.fromEntries(outcomes));
    setBusy(false);
  };
  useEffect(() => { void refresh(); }, [page]);
  if (!config) return null;
  return <section className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/60 p-5" data-testid={`core-service-${page}`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-900">{config.label}</h2><p className="mt-1 text-xs text-slate-600">Live records fetched from Nexus Core using the authenticated company Admin.</p></div>
      <button onClick={() => void refresh()} disabled={busy} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold">{busy ? 'Refreshing…' : 'Refresh live records'}</button></div>
    {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
    <div className="mt-4 grid gap-3 xl:grid-cols-2">{config.paths.map(path => <article key={path} className="min-w-0 rounded-xl border bg-white p-3"><h3 className="font-mono text-xs text-slate-500">{path}</h3>
      <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-700">{records[path] === undefined ? 'Loading canonical service data…' : JSON.stringify(records[path], null, 2)}</pre></article>)}</div>
  </section>;
};
