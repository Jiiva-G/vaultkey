import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { avatarIndex, scorePassword, STRENGTH_LABELS } from '../../lib/passwords';

export function Logo({ size = 28, withText = true }) {
    return (
        <span className="logo">
            <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
                <rect width="32" height="32" rx="8" fill="var(--accent)" />
                <path d="M16 6.5l7.5 3v6.2c0 4.6-3.1 8.4-7.5 9.8-4.4-1.4-7.5-5.2-7.5-9.8V9.5l7.5-3z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
                <circle cx="16" cy="14.5" r="2.2" fill="#fff" />
                <path d="M16 16.5v3.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {withText && <span className="logo-text">PassManager</span>}
        </span>
    );
}

export function Avatar({ name, size = 'md' }) {
    const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
    return <span className={`avatar avatar-${size} av-${avatarIndex(name || '')}`} aria-hidden>{letter}</span>;
}

export function PasswordInput({ value, onChange, id, placeholder, autoComplete, autoFocus, required, minLength, mono = false, ...rest }) {
    const [show, setShow] = useState(false);
    return (
        <div className="input-group">
            <input
                id={id}
                type={show ? 'text' : 'password'}
                className={`input ${mono ? 'mono' : ''}`}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                autoComplete={autoComplete}
                autoFocus={autoFocus}
                required={required}
                minLength={minLength}
                spellCheck={false}
                {...rest}
            />
            <button
                type="button"
                className="input-addon"
                onClick={() => setShow(s => !s)}
                aria-label={show ? 'Hide password' : 'Show password'}
                title={show ? 'Hide' : 'Show'}
            >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
        </div>
    );
}

export function StrengthMeter({ password, showLabel = true }) {
    const score = password ? scorePassword(password) : -1;
    return (
        <div className={`strength strength-${score}`} aria-label={score >= 0 ? `Strength: ${STRENGTH_LABELS[score]}` : undefined}>
            <div className="strength-bars">
                {[0, 1, 2, 3].map(i => <span key={i} className={score > i || (score === 0 && i === 0) ? 'on' : ''} />)}
            </div>
            {showLabel && <span className="strength-label">{score >= 0 ? STRENGTH_LABELS[score] : ' '}</span>}
        </div>
    );
}

export function Field({ label, htmlFor, hint, children, action }) {
    return (
        <div className="field">
            {(label || action) && (
                <div className="field-head">
                    {label && <label htmlFor={htmlFor}>{label}</label>}
                    {action}
                </div>
            )}
            {children}
            {hint && <p className="field-hint">{hint}</p>}
        </div>
    );
}

export function Alert({ type = 'info', icon: Icon, children }) {
    return (
        <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : undefined}>
            {Icon && <Icon size={18} aria-hidden className="alert-icon" />}
            <div>{children}</div>
        </div>
    );
}

export function Kbd({ children }) {
    return <kbd className="kbd">{children}</kbd>;
}

export function Spinner({ size = 18 }) {
    return <span className="spinner" style={{ width: size, height: size }} aria-hidden />;
}
