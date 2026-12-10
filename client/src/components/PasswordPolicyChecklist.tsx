import { Check, X } from 'lucide-react';
import type { PasswordEvaluation } from '../utils/passwordPolicy';

export function PasswordPolicyChecklist({
  password,
  evaluation,
}: {
  password: string;
  evaluation: PasswordEvaluation;
}) {
  if (!password) return null;

  const rules = [
    { key: 'minLength', label: 'At least 8 characters', met: evaluation.minLength && evaluation.maxLength },
    { key: 'uppercase', label: 'One uppercase letter (A-Z)', met: evaluation.uppercase },
    { key: 'lowercase', label: 'One lowercase letter (a-z)', met: evaluation.lowercase },
    { key: 'digit', label: 'One number (0-9)', met: evaluation.digit },
    { key: 'special', label: 'One special character (!@#$%^&*_-)', met: evaluation.special },
    { key: 'noSpaces', label: 'No spaces', met: evaluation.noSpaces },
    {
      key: 'unique',
      label: 'Not a common password or your name/email',
      met: evaluation.notCommon && evaluation.noPersonalInfo,
    },
  ];

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
        <span className="obs-muted">Password Strength</span>
        <span style={{ fontWeight: 700, color: evaluation.strengthColor }}>
          {evaluation.strengthLabel}
        </span>
      </div>
      <div className="obs-strength-bar">
        <div
          className="obs-strength-fill"
          style={{ width: `${evaluation.strengthPct}%`, background: evaluation.strengthColor }}
        />
      </div>

      <ul className="obs-pw-rules" aria-label="Password requirements">
        {rules.map((r) => (
          <li key={r.key} className={`obs-pw-rule ${r.met ? 'met' : 'unmet'}`}>
            {r.met ? <Check size={13} /> : <X size={13} />}
            <span>{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
