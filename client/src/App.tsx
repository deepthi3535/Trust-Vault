import { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, ApiError, type OwnedDocument, type User } from './api';
import { AuditPage } from './AuditPage';
import { AuthPage } from './AuthPage';
import { DashboardPage, type NavRoute } from './DashboardPage';
import { DocumentsPage } from './DocumentsPage';
import { ProfileSettingsPage } from './ProfileSettingsPage';

function extractShareTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-f0-9]+)$/i);
  return match ? match[1] : null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ShareLinkPage({ token, onBack }: { token: string; onBack: () => void }) {
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    doc: OwnedDocument | null;
    access: 'view' | 'download' | null;
  }>({ loading: true, error: null, doc: null, access: null });

  useEffect(() => {
    let active = true;
    api
      .resolveShareToken(token)
      .then((res) => {
        if (!active) return;
        setState({ loading: false, error: null, doc: res.document, access: res.access });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          loading: false,
          error: err instanceof ApiError ? err.message : 'Unable to open share link',
          doc: null,
          access: null,
        });
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (state.loading) {
    return <div className="card muted">Verifying share authorization on server...</div>;
  }

  if (state.error || !state.doc) {
    return (
      <div className="card">
        <div className="alert alert-error" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} />
            <div>
              <strong>Access Refused</strong>
              <div>{state.error || 'Document unavailable'}</div>
            </div>
          </div>
        </div>
        <button type="button" className="btn" onClick={onBack}>
          Return to Shared with Me
        </button>
      </div>
    );
  }

  const inlinePreviewable =
    state.doc.mime_type === 'application/pdf' ||
    state.doc.mime_type.startsWith('image/') ||
    state.doc.mime_type.startsWith('text/') ||
    state.doc.mime_type === 'application/json';

  return (
    <div className="card">
      <div className="section-header">
        <div>
          <h2>{state.doc.title}</h2>
          <div className="muted">
            Shared access: <strong>{state.access === 'download' ? 'Can download' : 'View only'}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {state.access === 'download' && (
            <a
              className="btn btn-primary btn-sm"
              href={`/api/shares/${encodeURIComponent(token)}/download`}
            >
              <Download size={14} />
              Download
            </a>
          )}
          <button type="button" className="btn btn-sm" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      {inlinePreviewable ? (
        <iframe
          title={state.doc.title}
          src={`/api/shares/${encodeURIComponent(token)}/view`}
          className="viewer-frame"
          style={{ height: '70vh' }}
        />
      ) : (
        <div className="muted" style={{ padding: '24px 0' }}>
          Binary format ({state.doc.mime_type}) cannot be rendered inline without downloading.{' '}
          {state.access === 'download'
            ? 'Use the Download button above.'
            : 'Ask the owner for Download permission to open it locally.'}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [auditDocId, setAuditDocId] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(() => extractShareTokenFromPath());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  function navigate(nextRoute: NavRoute) {
    setShareToken(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    if (nextRoute !== 'audit') {
      setAuditDocId(null);
    }
    setRoute(nextRoute);
    setMobileMenuOpen(false);
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setRoute('dashboard');
    setMobileMenuOpen(false);
  }

  if (checkingAuth) {
    return (
      <div className="auth-wrap">
        <div className="muted">Verifying secure session...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(u) => setUser(u)} />;
  }

  const navItems: Array<{ id: NavRoute; label: string; icon: JSX.Element }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
    { id: 'documents', label: 'My Documents', icon: <FileText size={16} /> },
    { id: 'shared', label: 'Shared with Me', icon: <Share2 size={16} /> },
    { id: 'audit', label: 'Audit Trail', icon: <History size={16} /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon size={16} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={16} /> },
  ];

  return (
    <div className="layout">
      <div
        className={`drawer-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div>
          <div className="sidebar-brand" onClick={() => navigate('dashboard')}>
            <span className="brand-badge">
              <ShieldCheck size={18} />
            </span>
            <div>
              <div className="brand-title">TrustVault</div>
              <div className="brand-sub">Zero-Trust Vault</div>
            </div>
          </div>

          <nav className="nav-group">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${!shareToken && route === item.id ? 'active' : ''}`}
                aria-current={!shareToken && route === item.id ? 'page' : undefined}
                onClick={() => navigate(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-summary">
            <span className="avatar">{getInitials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name}
              </div>
              <div className="muted" style={{ fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email}
              </div>
            </div>
          </div>
          <button type="button" className="nav-item" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="content-area">
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="brand-badge" style={{ width: 28, height: 28 }}>
              <ShieldCheck size={15} />
            </span>
            <strong>TrustVault</strong>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </header>

        <main className="main-container">
          {shareToken ? (
            <ShareLinkPage token={shareToken} onBack={() => navigate('shared')} />
          ) : route === 'dashboard' ? (
            <DashboardPage user={user} onNavigate={navigate} />
          ) : route === 'documents' ? (
            <DocumentsPage
              mode="owned"
              onOpenDocAudit={(docId) => {
                setAuditDocId(docId);
                setRoute('audit');
              }}
            />
          ) : route === 'shared' ? (
            <DocumentsPage
              mode="shared"
              onOpenDocAudit={(docId) => {
                setAuditDocId(docId);
                setRoute('audit');
              }}
            />
          ) : route === 'audit' ? (
            <AuditPage
              initialDocumentId={auditDocId}
              onClearDocumentFilter={() => setAuditDocId(null)}
            />
          ) : (
            <ProfileSettingsPage
              mode={route === 'profile' ? 'profile' : 'settings'}
              user={user}
              onUserUpdated={(updated) => setUser(updated)}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>
    </div>
  );
}
