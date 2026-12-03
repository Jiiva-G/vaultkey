import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

// Stack of open modals so Esc / Tab only affect the top-most one.
const stack = [];

/**
 * Accessible modal dialog: Esc closes, focus moves into the dialog and returns on close.
 */
export default function Modal({ title, description, onClose, children, footer, size = 'md', dismissible = true }) {
    const titleId = useId();
    const panelRef = useRef(null);
    const closeRef = useRef(onClose);
    useLayoutEffect(() => { closeRef.current = onClose; });

    useEffect(() => {
        const previouslyFocused = document.activeElement;
        const panel = panelRef.current;
        const first = panel?.querySelector('[autofocus], input:not([disabled]), select, textarea, button:not(.modal-x)');
        (first || panel)?.focus();

        const token = {};
        stack.push(token);

        const onKey = (e) => {
            if (stack[stack.length - 1] !== token) return;
            if (e.key === 'Escape' && dismissible) {
                e.stopPropagation();
                closeRef.current();
            }
            if (e.key === 'Tab' && panel) {
                const nodes = panel.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
                if (!nodes.length) return;
                const firstEl = nodes[0];
                const lastEl = nodes[nodes.length - 1];
                if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
                else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
            }
        };
        document.addEventListener('keydown', onKey, true);
        return () => {
            stack.splice(stack.indexOf(token), 1);
            document.removeEventListener('keydown', onKey, true);
            previouslyFocused?.focus?.();
        };
    }, [dismissible]);

    return createPortal(
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && dismissible) onClose(); }}>
            <div
                ref={panelRef}
                className={`modal modal-${size}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
            >
                <header className="modal-header">
                    <div>
                        <h2 id={titleId}>{title}</h2>
                        {description && <p className="modal-desc">{description}</p>}
                    </div>
                    {dismissible && (
                        <button className="icon-btn modal-x" onClick={onClose} aria-label="Close">
                            <X size={18} />
                        </button>
                    )}
                </header>
                <div className="modal-body">{children}</div>
                {footer && <footer className="modal-footer">{footer}</footer>}
            </div>
        </div>,
        document.body
    );
}
