import { useCallback, useEffect, useState } from 'react';
import { FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { PaginationBar } from '../components/PaginationBar.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api } from '../services/api.js';

export function AuditLogsPage() {
  const { error, showError, clear } = useFeedback();

  const [tab, setTab] = useState('audit');
  const [auditLogs, setAuditLogs] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'audit') {
        const res = await api.get('/audit-logs', {
          params: {
            page,
            limit: 20,
            ...(entityTypeFilter ? { entityType: entityTypeFilter } : {})
          }
        });
        setAuditLogs(res.data.data.auditLogs || []);
        setPagination(res.data.pagination || null);
      } else {
        const res = await api.get('/inventories/ledger', {
          params: { page, limit: 20 }
        });
        setLedger(res.data.data.ledger || []);
        setPagination(res.data.pagination || null);
      }
    } catch (err) {
      showError(err, 'Failed to load audit history.');
    } finally {
      setLoading(false);
    }
  }, [tab, page, entityTypeFilter, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Audit Trail & Inventory Ledger</h1>
        <p className="mt-1 text-sm text-slate-500">
          Append-only records tracking every operational action and exact bucket delta.
        </p>
      </div>

      <FeedbackBanner error={error} onDismiss={clear} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('audit');
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'audit' ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            Audit Logs
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('ledger');
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'ledger' ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            Inventory Ledger
          </button>
        </div>

        {tab === 'audit' && (
          <select
            value={entityTypeFilter}
            onChange={(e) => {
              setEntityTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="">All Entity Types</option>
            <option value="DONATION">DONATION</option>
            <option value="INVENTORY">INVENTORY</option>
            <option value="REQUIREMENT">REQUIREMENT</option>
            <option value="ALLOCATION">ALLOCATION</option>
            <option value="DELIVERY">DELIVERY</option>
            <option value="USER">USER</option>
          </select>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <LoadingState />
        ) : tab === 'audit' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Event</th>
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">Qty</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{log.eventType}</td>
                    <td className="px-4 py-3">
                      {log.entityType} <span className="text-slate-400">({log.entityId})</span>
                    </td>
                    <td className="px-4 py-3">{log.quantity ?? '-'}</td>
                    <td className="px-4 py-3">
                      {log.actorId?.name || 'System'}{' '}
                      <span className="text-slate-400">({log.actorId?.role || '-'})</span>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-slate-500">
                      {log.metadata ? JSON.stringify(log.metadata) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 font-semibold">Centre / Item</th>
                  <th className="px-4 py-3 font-semibold">Event</th>
                  <th className="px-4 py-3 font-semibold">Δ Total</th>
                  <th className="px-4 py-3 font-semibold">Δ Avail</th>
                  <th className="px-4 py-3 font-semibold">Δ Res</th>
                  <th className="px-4 py-3 font-semibold">Δ Transit</th>
                  <th className="px-4 py-3 font-semibold">Δ Deliv</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((row) => (
                  <tr key={row._id}>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {row.centreId} · {row.itemType}
                    </td>
                    <td className="px-4 py-3">{row.eventType}</td>
                    <td className="px-4 py-3">{row.deltaTotal}</td>
                    <td className="px-4 py-3">{row.deltaAvailable}</td>
                    <td className="px-4 py-3">{row.deltaReserved}</td>
                    <td className="px-4 py-3">{row.deltaInTransit}</td>
                    <td className="px-4 py-3">{row.deltaDelivered}</td>
                    <td className="px-4 py-3 text-slate-500">{row.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>
    </div>
  );
}
