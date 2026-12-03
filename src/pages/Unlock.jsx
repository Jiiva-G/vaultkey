import { useState } from 'react';
import { Navigate, Link, useNavigate } from 'react-router-dom';
import { Lock, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Logo, PasswordInput, Alert, Spinner } from '../components/common/ui';

export default function Unlock() {
    const { currentUser, isAuthenticated, unlock, logout, displayName } = useAuth();
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    if (!currentUser) return <Navigate to="/login" replace />;
    if (isAuthenticated) return <Navigate to="/vault" replace />;

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await unlock(password);
            navigate('/vault', { replace: true });
        } catch (err) {
            setError(err.message);
            setPassword('');
            setLoading(false);
        }
    }

    return (
        <div className="center-screen unlock-screen">
            <div className="unlock-card">
                <Logo size={40} withText={false} />
                <div className="unlock-lock"><Lock size={14} /> Vault locked</div>
                <h1 className="auth-title">Welcome back, {displayName}</h1>
                <p className="auth-sub">{currentUser.email}</p>

                {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}

                <form onSubmit={handleSubmit} className="form-stack">
                    <input type="email" value={currentUser.email} autoComplete="username" readOnly hidden />
                    <PasswordInput
                        id="unlock-password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Master password"
                        autoComplete="current-password"
                        aria-label="Master password"
                        autoFocus
                        required
                    />
                    <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading || !password}>
                        {loading && <Spinner size={16} />}
                        {loading ? 'Unlocking…' : 'Unlock'}
                    </button>
                </form>

                <div className="unlock-links">
                    <Link to="/recover">Use recovery key</Link>
                    <span aria-hidden>·</span>
                    <button className="link-btn" onClick={async () => { await logout(); navigate('/login', { replace: true }); }}>
                        Sign out
                    </button>
                </div>
            </div>
        </div>
    );
}
