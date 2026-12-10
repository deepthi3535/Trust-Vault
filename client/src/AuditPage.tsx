import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  LayoutList,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api, ApiError, type AuditEntry, type AuditStats, type AuditVerification } from './api';
import { AuditTable, AuditTimeline } from './components/AuditViews';
import { EmptyState, LoadingSkeleton, PageHeader, SecurityStatus, StatCard } from './components/ui';

interface AuditPageProps {
  initialDocumentId?: string | null;
  onClearDocumentFilter?: () => void;
}

export function AuditPage({ initialDocumentId, onClearDocumentFilter }: AuditPageProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [actionFilter, setActionFilter] = useState('');
  const [docFilter, setDocFilter] = useState(initialDocumentId || '');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [copiedHead, setCopiedHead] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDocFilter(initialDocumentId || '');
    setPage(1);
  }, [initialDocumentId]);

  async function loadAudit(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const [logRes, verifyRes] = await Promise.all([
        api.getAuditLog({
          action: actionFilter || undefined,
          documentId: docFilter || undefined,
          search: search || undefined,
          page: targetPage,
          pageSize: 25,
        }),
        api.verifyAuditChain(),
      ]);
      setEntries(logRes.entries);
      setStats(logRes.stats);
      setTotal(logRes.total);
      setTotalPages(logRes.totalPages);
      setPage(logRes.page);
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load security audit trail');
    } finally {
      setLoading(false);
    }
  }

  async function handleReverify() {
    setVerifying(true);
    try {
      const verifyRes = await api.verifyAuditChain();
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Chain verification failed');
    } finally {
      setVerifying(false);
    }
  }

  async function copyHeadHash(hash: string) {
    await navigator.clipboard.writeText(hash);
    setCopiedHead(true);
    setTimeout(() => setCopiedHead(false), 1800);
  }

  useEffect(() => {
    void loadAudit(1);
  }, [actionFilter, docFilter, search]);

  return (
    <div>
      <PageHeader
        title="Security Audit Center"
        description="Track, verify and investigate every security-relevant document action."
        actions={
          <button
            type="button"
            className="obs-btn obs-btn-primary"
            disabled={verifying}
            onClick={() => void handleReverify()}
          >
            <RefreshCw size={14} />
            {verifying ? 'Verifying Chain...' : 'Re-verify Chain'}
          </button>
        }
      />

      {verification && (
        <SecurityStatus
          verification={verification}
          action={
            <button
              type="button"
              className="obs-btn obs-btn-sm"
              onClick={() => void copyHeadHash(verification.headHash)}
            >
              {copiedHead ? <Check size={13} /> : <Copy size={13} />}
              {copiedHead ? 'Copied Hash' : 'Copy Head Hash'}
            </button>
          }
        />
      )}

      {stats && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 14,
            marginBottom: 20,
          }}
        >
          <StatCard label="Total Events" value={stats.totalEvents} />
          <StatCard label="Logins" value={stats.logins} />
          <StatCard label="Uploads" value={stats.uploads} />
          <StatCard label="Shares" value={stats.shares} />
          <StatCard
            label="Latest Activity"
            value={entries[0] ? `#${entries[0].seq}` : '—'}
            sub={entries[0] ? entries[0].action : 'No entries'}
          />
        </div>
      )}

      <div className="obs-card">
        <div className="obs-section-head">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
            <div className="obs-input-icon-wrap" style={{ maxWidth: 290, flex: 1, minWidth: 200 }}>
              <Search size={15} className="obs-input-leading" />
              <input
                aria-label="Search audit trail"
                className="obs-input"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, document, target..."
              />
            </div>

            <select
              aria-label="Filter by audit action"
              className="obs-select"
              style={{ maxWidth: 205 }}
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">All actions</option>
              <option value="upload">upload</option>
              <option value="share">share</option>
              <option value="permission_change">permission_change</option>
              <option value="revoke">revoke</option>
              <option value="view">view</option>
              <option value="download">download</option>
              <option value="delete">delete</option>
              <option value="access_denied">access_denied</option>
              <option value="login">login</option>
              <option value="logout">logout</option>
              <option value="register">register</option>
              <option value="profile_update">profile_update</option>
              <option value="password_change">password_change</option>
              <option value="session_revoke">session_revoke</option>
            </select>

            {docFilter && (
              <button
                type="button"
                className="obs-btn obs-btn-sm"
                onClick={() => {
                  setDocFilter('');
                  onClearDocumentFilter?.();
                }}
              >
                Clear doc filter ({docFilter.slice(0, 8)}...)
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`obs-btn obs-btn-sm ${viewMode === 'table' ? 'obs-btn-primary' : ''}`}
              onClick={() => setViewMode('table')}
            >
              Table
            </button>
            <button
              type="button"
              className={`obs-btn obs-btn-sm ${viewMode === 'timeline' ? 'obs-btn-primary' : ''}`}
              onClick={() => setViewMode('timeline')}
            >
              <LayoutList size={13} />
              Timeline
            </button>
          </div>
        </div>

        {error && (
          <div className="obs-alert obs-alert-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No Audit Events Found"
            description="No audit entries match your current filter or none have been recorded yet."
          />
        ) : viewMode === 'table' ? (
          <AuditTable entries={entries} />
        ) : (
          <AuditTimeline entries={entries} />
        )}

        {totalPages > 1 && (
          <div className="obs-pagination">
            <span className="obs-muted">
              Page {page} of {totalPages} ({total} matching entries)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="obs-btn obs-btn-sm"
                disabled={page <= 1}
                onClick={() => void loadAudit(page - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                className="obs-btn obs-btn-sm"
                disabled={page >= totalPages}
                onClick={() => void loadAudit(page + 1)}
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
