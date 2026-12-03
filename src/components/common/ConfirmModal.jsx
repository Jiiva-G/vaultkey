import { useState } from 'react';
import Modal from './Modal';

export default function ConfirmModal({ isOpen, onClose, onConfirm, title, message, confirmLabel = 'Confirm', type = 'danger' }) {
    const [busy, setBusy] = useState(false);
    if (!isOpen) return null;

    const handleConfirm = async () => {
        setBusy(true);
        try {
            await onConfirm();
            onClose();
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={title}
            onClose={onClose}
            size="sm"
            footer={
                <>
                    <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
                    <button className={`btn ${type === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={handleConfirm} disabled={busy} autoFocus>
                        {busy ? 'Working…' : confirmLabel}
                    </button>
                </>
            }
        >
            <p className="text-2">{message}</p>
        </Modal>
    );
}
