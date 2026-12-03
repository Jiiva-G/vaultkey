import { useEffect, useLayoutEffect, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';

const ICONS = {
    success: CheckCircle2,
    error: AlertCircle,
    info: Info,
};

export default function Toast({ message, type = 'info', onClose }) {
    const closeRef = useRef(onClose);
    useLayoutEffect(() => { closeRef.current = onClose; });

    useEffect(() => {
        const t = setTimeout(() => closeRef.current(), type === 'error' ? 6000 : 3200);
        return () => clearTimeout(t);
    }, [type]);

    const Icon = ICONS[type] || Info;
    return (
        <div className={`toast toast-${type}`}>
            <Icon size={18} className="toast-icon" aria-hidden />
            <span className="toast-message">{message}</span>
            <button className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Dismiss">
                <X size={14} />
            </button>
        </div>
    );
}
