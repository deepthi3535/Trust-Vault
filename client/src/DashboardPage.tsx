import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  FileText,
  FolderLock,
  History,
  Lock,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api, ApiError, type DashboardData, type User } from './api';
import type { NavRoute } from './components/AppShell';
import { EmptyState, LoadingSkeleton, SecurityStatus, StatCard } from './components/ui';

interface DashboardPageProps {
  user: User;
  onNavigate: (route: NavRoute, options?: { openUpload?: boolean }) => void;
}

export function DashboardPage({ user, onNavigate }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load command center');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* Security Command Center Header */}
      <section className="obs-command-hero">
        <div>
          <div className="obs-badge obs-badge-violet" style={{ marginBottom: 10 }}>
            <ShieldCheck size={12} />
            Zero-Trust Security Command Center
          </div>
          <h1 className="obs-page-title" style={{ fontSize: 'clamp(1.45rem, 2.5vw, 1.95rem)' }}>
            Welcome back, {user.name}
          </h1>
          <p className="obs-muted" style={{ margin: '6px 0 0' }}>
            {todayFormatted} · All document access, permissions, and revocations are verified server-side.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="obs-btn obs-btn-primary"
            onClick={() => onNavigate('documents', { openUpload: true })}
          >
            <Upload size={15} />
            Quick Upload
          </button>
          <button type="button" className="obs-btn" onClick={() => onNavigate('audit')}>
            <History size={15} />
            Audit Trail
          </button>
        </div>
      </section>

      {error && (
        <div className="obs-alert obs-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="obs-card">
          <LoadingSkeleton rows={4} />
        </div>
      ) : (
        <>
          <SecurityStatus
            verification={data.auditStatus}
            action={
              <button type="button" className="obs-btn obs-btn-sm" onClick={() => onNavigate('audit')}>
                Verify &amp; Inspect
                <ArrowRight size={13} />
              </button>
            }
          />

          <div className="obs-stats-grid">
            <StatCard
              label="Total Documents"
              value={data.stats.totalDocuments}
              sub="Owned & shared accessible"
              icon={<FileText size={19} />}
            />
            <StatCard
              label="Owned Documents"
              value={data.stats.ownedDocuments}
              sub="Private encrypted vault"
              icon={<FolderLock size={19} />}
            />
            <StatCard
              label="Shared Documents"
              value={data.stats.sharedWithMeDocuments}
              sub={`${data.stats.activeSharesGranted} active share(s) granted`}
              icon={<Share2 size={19} />}
            />
            <StatCard
              label="Recent Security Events"
              value={data.recentActivity.length}
              sub={`Chain total: ${data.auditStatus.totalEntries}`}
              icon={<Activity size={19} />}
            />
          </div>

          <div className="obs-two-col">
            <div className="obs-card">
              <div className="obs-section-head">
                <h2>Recent Documents</h2>
                <button type="button" className="obs-btn obs-btn-sm" onClick={() => onNavigate('documents')}>
                  Open Workspace
                </button>
              </div>

              {data.recentDocuments.length === 0 ? (
                <EmptyState
                  title="Your Vault Is Empty"
                  description="Upload your first confidential document. All files stay private by default until shared."
                  action={
                    <button
                      type="button"
                      className="obs-btn obs-btn-sm obs-btn-primary"
                      onClick={() => onNavigate('documents', { openUpload: true })}
                    >
                      <Upload size={14} />
                      Upload First Document
                    </button>
                  }
                />
              ) : (
                <div className="obs-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Document</th>
                        <th>Permission</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentDocuments.map((doc) => (
                        <tr key={`${doc.id}-${doc.access}`}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{doc.title}</div>
                            <div className="obs-muted obs-mono">{doc.original_filename}</div>
                          </td>
                          <td>
                            <span
                              className={`obs-badge ${
                                doc.access === 'owner'
                                  ? 'obs-badge-success'
                                  : doc.access === 'download'
                                    ? 'obs-badge-violet'
                                    : 'obs-badge-sky'
                              }`}
                            >
                              {doc.access === 'owner'
                                ? 'OWNER'
                                : doc.access === 'download'
                                  ? 'DOWNLOAD'
                                  : 'VIEW ONLY'}
                            </span>
                          </td>
                          <td className="obs-muted">{new Date(doc.timestamp).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="obs-card">
              <div className="obs-section-head">
                <h2>Recent Security Activity</h2>
                <button type="button" className="obs-btn obs-btn-sm" onClick={() => onNavigate('audit')}>
                  Security Center
                </button>
              </div>

              {data.recentActivity.length === 0 ? (
                <EmptyState
                  title="No Security Activity"
                  description="Actions such as uploads, shares, views, downloads, and revocations appear here."
                />
              ) : (
                <div className="obs-timeline">
                  {data.recentActivity.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="obs-timeline-item">
                      <span className="obs-mono obs-badge obs-badge-neutral">#{entry.seq}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span
                            className={`obs-badge ${
                              entry.action === 'access_denied' || entry.action === 'delete'
                                ? 'obs-badge-danger'
                                : entry.action === 'revoke'
                                  ? 'obs-badge-warning'
                                  : entry.action === 'share'
                                    ? 'obs-badge-violet'
                                    : 'obs-badge-sky'
                            }`}
                          >
                            {entry.action}
                          </span>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{entry.actor_email}</span>
                        </div>
                        {entry.document_title && (
                          <div className="obs-muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                            <Lock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                            {entry.document_title}
                          </div>
                        )}
                      </div>
                      <span className="obs-muted obs-mono" style={{ fontSize: '0.72rem' }}>
                        {new Date(entry.created_at).toISOString().slice(11, 19)}Z
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="obs-card" style={{ marginTop: 20 }}>
            <div className="obs-section-head" style={{ marginBottom: 10 }}>
              <h2>Document Sharing Overview</h2>
              <button type="button" className="obs-btn obs-btn-sm" onClick={() => onNavigate('shared')}>
                View Shared With Me
              </button>
            </div>
            <div className="obs-two-col">
              <div className="obs-timeline-item">
                <Share2 size={18} color="#8B5CF6" />
                <div>
                  <strong>Active Outbound Shares: {data.stats.activeSharesGranted}</strong>
                  <div className="obs-muted" style={{ fontSize: '0.8rem' }}>
                    Granular VIEW or DOWNLOAD grants you issued on your owned documents.
                  </div>
                </div>
              </div>
              <div className="obs-timeline-item">
                <FolderLock size={18} color="#38BDF8" />
                <div>
                  <strong>Inbound Shared Files: {data.stats.sharedWithMeDocuments}</strong>
                  <div className="obs-muted" style={{ fontSize: '0.8rem' }}>
                    Files shared with your verified identity, checked live on every request.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
