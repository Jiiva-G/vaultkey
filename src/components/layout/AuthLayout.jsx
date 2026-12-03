import { ShieldCheck, KeyRound, CloudOff, Lock } from 'lucide-react';
import { Logo } from '../common/ui';

const POINTS = [
    [Lock, 'Encrypted on your device', 'AES-256 encryption happens before anything leaves your computer.'],
    [KeyRound, 'Only you hold the key', 'Your master password is never stored. Not even we can read your vault.'],
    [ShieldCheck, 'Password health checks', 'Spot weak and reused passwords and fix them in one place.'],
    [CloudOff, 'Works when you are offline', 'Your encrypted vault is cached so you can unlock it anywhere.'],
];

export default function AuthLayout({ children }) {
    return (
        <div className="auth-shell">
            <aside className="auth-aside">
                <Logo size={32} />
                <div className="auth-aside-body">
                    <h2 className="auth-aside-title">Every password.<br />One secure vault.</h2>
                    <ul className="auth-points">
                        {POINTS.map(([Icon, title, text]) => (
                            <li key={title}>
                                <span className="auth-point-icon"><Icon size={18} /></span>
                                <div>
                                    <strong>{title}</strong>
                                    <p>{text}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="auth-aside-foot">Zero-knowledge encryption · AES-256-GCM · PBKDF2</p>
            </aside>
            <main className="auth-main">
                <div className="auth-mobile-logo"><Logo /></div>
                <div className="auth-card">{children}</div>
            </main>
        </div>
    );
}
