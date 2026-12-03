import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import Toast from '../components/common/Toast';

const ToastContext = createContext(null);

export function useToast() {
    return useContext(ToastContext);
}

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(0);

    const remove = useCallback(id => setToasts(prev => prev.filter(t => t.id !== id)), []);

    const add = useCallback((message, type = 'info') => {
        const id = ++nextId.current;
        setToasts(prev => [...prev.slice(-3), { id, message, type }]);
    }, []);

    const api = useMemo(() => ({
        success: msg => add(msg, 'success'),
        error: msg => add(msg, 'error'),
        info: msg => add(msg, 'info'),
    }), [add]);

    return (
        <ToastContext.Provider value={api}>
            {children}
            <div className="toast-region" role="status" aria-live="polite">
                {toasts.map(t => (
                    <Toast key={t.id} message={t.message} type={t.type} onClose={() => remove(t.id)} />
                ))}
            </div>
        </ToastContext.Provider>
    );
}
