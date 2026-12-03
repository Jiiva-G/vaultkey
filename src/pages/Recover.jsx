import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AlertCircle, Info, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import RecoveryKeyPanel from '../components/common/RecoveryKeyPanel';
import { Field, PasswordInput, Alert, Spinner } from '../components/common/ui';

/** Format input as RK-XXXX-XXXX-XXXX-XXXX while typing/pasting. */
function formatKey(raw) {
    const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^RK/, '').slice(0, 16);
    const groups = chars.match(/.{1,4}/g) || [];
    return groups.length ? `RK-${groups.join('-')}` : '';
}

export default function Recover() {
    const { currentUser, recoverVault } = useAuth();
    const [recoveryKey, setRecoveryKey] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [newRecoveryKey, setNewRecoveryKey] = useState('');
    const navigate = useNavigate();

    if (newRecoveryKey) {
        return (
            <AuthLayout>
                <Alert type="success" icon={CheckCircle2}><strong>Your vault is unlocked.</strong> All your items were restored.</Alert>
                <h1 className="auth-title">Save your new recovery key</h1>
                <p className="auth-sub">Your old recovery key no longer works. Keep this one safe.</p>
                <RecoveryKeyPanel recoveryKey={newRecoveryKey} email={currentUser?.email} onDone={() => navigate('/vault', { replace: true })} />
            </AuthLayout>
        );
    }

    if (!currentUser) {
        return (
            <AuthLayout>
                <h1 className="auth-title">Recover your vault</h1>
                <p className="auth-sub">First, sign in to your account so we can verify it's you.</p>
                <Alert type="info" icon={Info}>
                    Forgot your password? Use <b>Forgot password?</b> on the sign-in screen to reset it by email, sign in with the new password, then come back here with your recovery key.
                </Alert>
                <Link to="/login" className="btn btn-primary btn-lg btn-block">Go to sign in</Link>
            </AuthLayout>
        );
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const result = await recoverVault(recoveryKey.trim(), password);
            setNewRecoveryKey(result.newRecoveryKey);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthLayout>
            <h1 className="auth-title">Recover your vault</h1>
            <p className="auth-sub">Signed in as <strong>{currentUser.email}</strong></p>

            {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}

            <form onSubmit={handleSubmit} className="form-stack">
                <Field label="Recovery key" htmlFor="rk" hint="Found in your PassManager Recovery Kit.">
                    <input
                        id="rk"
                        className="input mono"
                        value={recoveryKey}
                        onChange={e => setRecoveryKey(formatKey(e.target.value))}
                        placeholder="RK-XXXX-XXXX-XXXX-XXXX"
                        autoComplete="off"
                        spellCheck={false}
                        autoFocus
                        required
                    />
                </Field>
                <Field label="Current account password" htmlFor="acct-pw" hint="The password you just signed in with. It becomes your master password.">
                    <PasswordInput id="acct-pw" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
                </Field>
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading || recoveryKey.length < 22}>
                    {loading && <Spinner size={16} />}
                    {loading ? 'Restoring…' : 'Restore vault'}
                </button>
            </form>
            <p className="auth-foot"><Link to="/login">Cancel</Link></p>
        </AuthLayout>
    );
}
