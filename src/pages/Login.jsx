import { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { MailCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import { Field, PasswordInput, Alert, Spinner } from '../components/common/ui';

export default function Login() {
    const { login, resetPassword, isAuthenticated, isLocked } = useAuth();
    // Redirect only based on the state at first render, so an in-progress sign-in can choose its own route.
    const [initial] = useState(() => (isAuthenticated ? '/vault' : isLocked ? '/unlock' : null));
    const [mode, setMode] = useState('login'); // 'login' | 'reset'
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    if (initial) return <Navigate to={initial} replace />;

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setMessage('');
        setLoading(true);
        try {
            if (mode === 'reset') {
                await resetPassword(email.trim());
                setMessage('If an account exists for this email, a reset link is on its way. Check your inbox.');
                setMode('login');
            } else {
                const result = await login(email.trim(), password);
                navigate(result.requiresRecovery ? '/recover' : '/vault', { replace: true });
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    const switchMode = (next) => {
        setMode(next);
        setError('');
        setMessage('');
    };

    return (
        <AuthLayout>
            {mode === 'reset' && (
                <button className="link-btn back-link" onClick={() => switchMode('login')}>
                    <ArrowLeft size={16} /> Back to sign in
                </button>
            )}
            <h1 className="auth-title">{mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h1>
            <p className="auth-sub">
                {mode === 'reset'
                    ? "We'll email you a link to set a new account password."
                    : 'Sign in to unlock your vault.'}
            </p>

            {message && <Alert type="success" icon={MailCheck}>{message}</Alert>}
            {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}

            <form onSubmit={handleSubmit} className="form-stack">
                <Field label="Email" htmlFor="email">
                    <input
                        id="email"
                        type="email"
                        className="input"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        autoComplete="username"
                        autoFocus
                        required
                        placeholder="you@example.com"
                    />
                </Field>

                {mode === 'login' && (
                    <Field
                        label="Master password"
                        htmlFor="password"
                        action={<button type="button" className="link-btn" onClick={() => switchMode('reset')}>Forgot password?</button>}
                    >
                        <PasswordInput
                            id="password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                            placeholder="Enter your master password"
                        />
                    </Field>
                )}

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
                    {loading && <Spinner size={16} />}
                    {loading ? (mode === 'reset' ? 'Sending…' : 'Unlocking vault…') : mode === 'reset' ? 'Send reset link' : 'Sign in'}
                </button>
            </form>

            {mode === 'reset' ? (
                <div className="help-box">
                    <strong>After resetting your password</strong>
                    <ol>
                        <li>Open the link in the email and choose a new password.</li>
                        <li>Sign in here with the new password.</li>
                        <li>Enter your <b>Recovery Key</b> to unlock your existing vault.</li>
                    </ol>
                </div>
            ) : (
                <p className="auth-foot">
                    New to PassManager? <Link to="/register">Create a free vault</Link>
                </p>
            )}
        </AuthLayout>
    );
}
