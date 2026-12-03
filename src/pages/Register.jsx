import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AlertCircle, Check, Circle, KeyRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import RecoveryKeyPanel from '../components/common/RecoveryKeyPanel';
import { Field, PasswordInput, StrengthMeter, Alert, Spinner } from '../components/common/ui';

function requirements(pw) {
    const variety = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
    return [
        ['At least 12 characters', pw.length >= 12],
        ['3 of: uppercase, lowercase, number, symbol', variety >= 3],
    ];
}

export default function Register() {
    const [step, setStep] = useState('form'); // 'form' | 'recovery'
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [agree, setAgree] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [recoveryKey, setRecoveryKey] = useState('');

    const { register } = useAuth();
    const navigate = useNavigate();
    const reqs = requirements(password);
    const allMet = reqs.every(([, ok]) => ok);
    const mismatch = confirm.length > 0 && confirm !== password;

    async function handleSubmit(e) {
        e.preventDefault();
        if (!allMet) return setError('Your master password does not meet the requirements yet.');
        if (password !== confirm) return setError('Passwords do not match.');
        setError('');
        setLoading(true);
        try {
            const result = await register(email.trim(), password, name.trim());
            setRecoveryKey(result.recoveryKey);
            setStep('recovery');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    if (step === 'recovery') {
        return (
            <AuthLayout>
                <div className="step-pill"><KeyRound size={14} /> Step 2 of 2</div>
                <h1 className="auth-title">Save your recovery key</h1>
                <p className="auth-sub">
                    If you ever forget your master password, this key is the only way back into your vault.
                </p>
                <RecoveryKeyPanel recoveryKey={recoveryKey} email={email} onDone={() => navigate('/vault', { replace: true })} />
            </AuthLayout>
        );
    }

    return (
        <AuthLayout>
            <div className="step-pill">Step 1 of 2</div>
            <h1 className="auth-title">Create your vault</h1>
            <p className="auth-sub">One strong master password protects everything else.</p>

            {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}

            <form onSubmit={handleSubmit} className="form-stack">
                <Field label="Your name" htmlFor="name">
                    <input id="name" className="input" value={name} onChange={e => setName(e.target.value)} autoComplete="name" autoFocus required placeholder="Jane Doe" />
                </Field>
                <Field label="Email" htmlFor="email">
                    <input id="email" type="email" className="input" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required placeholder="you@example.com" />
                </Field>
                <Field label="Master password" htmlFor="password">
                    <PasswordInput id="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required placeholder="Create a master password" />
                    {password && <StrengthMeter password={password} />}
                    <ul className="req-list">
                        {reqs.map(([label, ok]) => (
                            <li key={label} className={ok ? 'ok' : ''}>
                                {ok ? <Check size={14} /> : <Circle size={14} />} {label}
                            </li>
                        ))}
                    </ul>
                </Field>
                <Field label="Confirm master password" htmlFor="confirm" hint={mismatch ? 'Passwords do not match.' : undefined}>
                    <PasswordInput id="confirm" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required placeholder="Type it again" aria-invalid={mismatch} />
                </Field>

                <label className="check-row">
                    <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} required />
                    <span>I understand PassManager cannot reset my master password. I will need my recovery key.</span>
                </label>

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading || !agree}>
                    {loading && <Spinner size={16} />}
                    {loading ? 'Creating your vault…' : 'Create vault'}
                </button>
            </form>

            <p className="auth-foot">
                Already have an account? <Link to="/login">Sign in</Link>
            </p>
        </AuthLayout>
    );
}
