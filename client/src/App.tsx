import { useEffect, useState } from 'react';
import { Download, FileText, History, LogOut, ShieldAlert, ShieldCheck, User as UserIcon } from 'lucide-react';
import { api, ApiError, type OwnedDocument, type User } from './api';
import { AuditPage } from './AuditPage';
import { AuthPage } from './AuthPage';
import { DocumentsPage } from './DocumentsPage';

function extractShareTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-f0-9]+)$/i);
  return match ? match[1] : null;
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
        <div className="alert alert-error">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} />
            <div>
              <strong>Access Refused</strong>
              <div>{state.error || 'Document unavailable'}</div>
            </div>
          </div>
        </div>
        <button type="button" className="btn" onClick={onBack}>
          Return to My Documents
        </button>
      </div>
    );
  }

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
              style={{ textDecoration: 'none' }}
            >
              <Download size={14} />
              Download
            </a>
          )}
          <button type="button" className="btn btn-sm" onClick={onBack}>
            My Documents
          </button>
        </div>
      </div>

      <iframe
        title={state.doc.title}
        src={`/api/shares/${encodeURIComponent(token)}/view`}
        className="viewer-frame"
        style={{ height: '70vh' }}
      />
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState<'documents' | 'audit'>('documents');
  const [auditDocId, setAuditDocId] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(() => extractShareTokenFromPath());

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setTab('documents');
  }

  if (checkingAuth) {
    return (
      <div className="auth-wrap">
        <div className="muted">Checking session...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <div
            className="brand"
            onClick={() => {
              setShareToken(null);
              window.history.pushState({}, '', '/');
              setTab('documents');
            }}
          >
            <span className="brand-badge">
              <ShieldCheck size={18} />
            </span>
            <span>TrustVault</span>
          </div>

          <nav className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${!shareToken && tab === 'documents' ? 'active' : ''}`}
              onClick={() => {
                setShareToken(null);
                window.history.pushState({}, '', '/');
                setTab('documents');
              }}
            >
              <FileText size={15} />
              My Documents
            </button>
            <button
              type="button"
              className={`nav-tab ${!shareToken && tab === 'audit' ? 'active' : ''}`}
              onClick={() => {
                setShareToken(null);
                window.history.pushState({}, '', '/');
                setTab('audit');
              }}
            >
              <History size={15} />
              Audit Trail
            </button>
          </nav>
        </div>

        <div className="user-bar">
          <span className="user-pill">
            <UserIcon size={14} />
            <span>{user.email}</span>
            {user.role === 'admin' && <span className="badge badge-info">admin</span>}
          </span>
          <button type="button" className="btn btn-sm" onClick={handleLogout}>
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </header>

      <main className="main-container">
        {shareToken ? (
          <ShareLinkPage
            token={shareToken}
            onBack={() => {
              setShareToken(null);
              window.history.pushState({}, '', '/');
              setTab('documents');
            }}
          />
        ) : tab === 'documents' ? (
          <DocumentsPage
            onOpenDocAudit={(docId) => {
              setAuditDocId(docId);
              setTab('audit');
            }}
          />
        ) : (
          <AuditPage
            initialDocumentId={auditDocId}
            onClearDocumentFilter={() => setAuditDocId(null)}
          />
        )}
      </main>
    </div>
  );
}
