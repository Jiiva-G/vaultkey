import { Link, Navigate } from 'react-router-dom';
import { Lock, KeyRound, ShieldCheck, Wand2, Upload, MonitorDown, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Logo } from '../components/common/ui';
import { isDesktop } from '../lib/platform';

const FEATURES = [
    [Lock, 'Zero-knowledge encryption', 'Items are encrypted with AES-256 on your device. We only ever store scrambled data.'],
    [ShieldCheck, 'Password health', 'See weak, reused and old passwords at a glance and fix them fast.'],
    [Wand2, 'Strong password generator', 'Create unique passwords for every site in one click.'],
    [Upload, 'Easy import', 'Move in from Chrome, Edge, Firefox, Bitwarden or 1Password with a CSV.'],
    [KeyRound, 'Recovery key', 'Forgot your master password? Your personal recovery key gets you back in.'],
    [MonitorDown, 'Windows app', 'A fast desktop app that locks itself when your PC locks or sleeps.'],
];

export default function Home() {
    const { isAuthenticated, isLocked } = useAuth();
    if (isDesktop) return <Navigate to={isAuthenticated ? '/vault' : isLocked ? '/unlock' : '/login'} replace />;

    const primary = isAuthenticated ? ['/vault', 'Open my vault'] : isLocked ? ['/unlock', 'Unlock vault'] : ['/register', 'Create free vault'];

    return (
        <div className="landing">
            <header className="landing-nav">
                <Logo />
                <nav>
                    {!isAuthenticated && !isLocked && <Link to="/login" className="btn btn-ghost">Sign in</Link>}
                    <Link to={primary[0]} className="btn btn-primary">{primary[1]}</Link>
                </nav>
            </header>

            <section className="landing-hero">
                <span className="eyebrow"><Lock size={13} /> End-to-end encrypted</span>
                <h1>The calm, secure home<br />for all your passwords.</h1>
                <p>PassManager remembers every password so you don't have to. It's encrypted on your device and synced safely across your computers.</p>
                <div className="btn-row center">
                    <Link to={primary[0]} className="btn btn-primary btn-lg">{primary[1]} <ArrowRight size={16} /></Link>
                    {!isAuthenticated && !isLocked && <Link to="/login" className="btn btn-secondary btn-lg">I have an account</Link>}
                </div>
            </section>

            <section className="landing-grid" aria-label="Features">
                {FEATURES.map(([Icon, title, text]) => (
                    <article key={title} className="feature">
                        <span className="feature-icon"><Icon size={18} /></span>
                        <h3>{title}</h3>
                        <p>{text}</p>
                    </article>
                ))}
            </section>

            <footer className="landing-foot">
                <span>© {new Date().getFullYear()} PassManager</span>
                <span>AES-256-GCM · PBKDF2 · Your master password never leaves your device</span>
            </footer>
        </div>
    );
}
