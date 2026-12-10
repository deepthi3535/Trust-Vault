import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileLock2,
  History,
  Lock,
  ShieldCheck,
  Zap,
} from 'lucide-react';

interface HomePageProps {
  onLogin: () => void;
  onRegister: () => void;
}

export function HomePage({ onLogin, onRegister }: HomePageProps) {
  return (
    <div>
      <section className="hero-wrap">
        <div className="hero-grid">
          <div>
            <div className="hero-pill">
              <span className="hero-dot" />
              <span>Zero-Trust Document Security · Server-Enforced</span>
            </div>

            <h1 className="hero-title">
              Share What You Need.{' '}
              <span className="hero-title-highlight">Control Every Byte.</span>
            </h1>

            <p className="hero-subtitle">
              <strong>TrustVault</strong> keeps confidential documents private by default, enforces{' '}
              <strong>View vs. Download</strong> permissions on the server, revokes access
              instantly across every link, and records a tamper-evident SHA-256 audit trail.
            </p>

            <div className="hero-ctas">
              <button type="button" className="btn btn-primary" onClick={onRegister}>
                Get Started — Free
                <ArrowRight size={16} />
              </button>
              <button type="button" className="btn" onClick={onLogin}>
                Sign In to Vault
              </button>
            </div>

            <div className="hero-trust-row">
              <span className="hero-trust-item">
                <CheckCircle2 size={15} color="#10b981" />
                Private DB Blob Storage
              </span>
              <span className="hero-trust-item">
                <CheckCircle2 size={15} color="#10b981" />
                Immediate Link Revocation
              </span>
              <span className="hero-trust-item">
                <CheckCircle2 size={15} color="#10b981" />
                Hash-Chained Audit Log
              </span>
            </div>
          </div>

          <div className="hero-showcase" aria-hidden="true">
            <div className="hero-float-card" style={{ position: 'relative' }}>
              <div className="hero-float-badge">
                <span style={{ color: '#10b981' }}>●</span>
                Live Server Authorization
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="stat-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                    <FileLock2 size={20} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>Q4_Board_Financials.pdf</div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      Owned by Alice · Persistent DB Vault
                    </div>
                  </div>
                </div>
                <span className="badge badge-download">SHA-256 Verified</span>
              </div>

              <div style={{ marginTop: 18, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-view">
                  <Eye size={12} />
                  Bob: View Only
                </span>
                <span className="badge badge-info">
                  <Zap size={12} />
                  Instant Revoke
                </span>
                <span className="badge badge-private">
                  <Lock size={12} />
                  No-Store Headers
                </span>
              </div>
            </div>

            <div className="hero-float-subcard">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  className="stat-icon"
                  style={{ width: 36, height: 36, background: '#ecfdf5', color: '#10b981' }}
                >
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Audit Chain Verified</div>
                  <div className="muted" style={{ fontSize: '0.76rem' }}>
                    Append-only · Tamper-evident
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="badge badge-info">#1 upload</span>
                <span className="badge badge-download">#2 share</span>
                <span className="badge badge-view">#3 revoke</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="security" className="features-section">
        <div className="section-kicker">Core Guarantees</div>
        <h2 className="section-heading">Built to Pass Real Security Testing</h2>

        <div className="features-grid">
          <div className="feature-card">
            <span className="feature-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
              <Lock size={20} />
            </span>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem' }}>Private by Default (G1 & G4)</h3>
            <p className="muted" style={{ margin: 0 }}>
              Documents live inside database blob storage, never static URLs. Every API call
              verifies ownership or active share permission server-side.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon" style={{ background: '#ecfdf5', color: '#10b981' }}>
              <CheckCircle2 size={20} />
            </span>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem' }}>Instant Revocation & Levels (G2 & G3)</h3>
            <p className="muted" style={{ margin: 0 }}>
              Grant <strong>View Only</strong> or <strong>Can Download</strong> access. Revoking
              invalidates document IDs and share links immediately with zero caching.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
              <History size={20} />
            </span>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem' }}>Hash-Chained Audit Trail (G5)</h3>
            <p className="muted" style={{ margin: 0 }}>
              Every upload, share, view, download, revoke, and denied attempt writes a contiguous,
              SHA-256 hash-chained log protected by database triggers.
            </p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="features-section">
        <div className="section-kicker">How It Works</div>
        <h2 className="section-heading">Four Steps from Upload to Provable Audit</h2>

        <div className="steps-grid">
          <div className="step-card">
            <span className="step-num">1</span>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.96rem' }}>Upload Privately</h4>
            <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              Files are validated by magic bytes, fingerprinted with SHA-256, and locked to your owner ID.
            </p>
          </div>
          <div className="step-card">
            <span className="step-num">2</span>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.96rem' }}>Share Precisely</h4>
            <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              Grant registered colleagues <strong>View Only</strong> or <strong>Download</strong> access.
            </p>
          </div>
          <div className="step-card">
            <span className="step-num">3</span>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.96rem' }}>Revoke Anytime</h4>
            <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              One click terminates document ID and share-token access on the server instantaneously.
            </p>
          </div>
          <div className="step-card">
            <span className="step-num">4</span>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.96rem' }}>Verify Integrity</h4>
            <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              Re-verify the entire hash chain from sequence #1 to head in real time.
            </p>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={16} color="#4f46e5" />
          <strong>TrustVault</strong> — Zero-Trust Document Sharing
        </div>
        <div>Server-Enforced RBAC · Immediate Revocation · SHA-256 Audit Chain</div>
      </footer>
    </div>
  );
}
