import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useUpdates } from '../../lib/useUpdates';

/**
 * Desktop only: once an update has downloaded, offers to restart now.
 * If dismissed, the update still installs the next time the app quits.
 */
export default function UpdateBanner() {
    const { status, version, install } = useUpdates();
    const [dismissed, setDismissed] = useState(null);

    if (status !== 'ready' || dismissed === version) return null;

    return (
        <div className="update-banner" role="status">
            <Download size={16} className="update-icon" />
            <span className="update-text">
                <strong>Version {version} is ready.</strong> Restart to update.
            </span>
            <button className="btn btn-primary btn-sm" onClick={install}>Restart now</button>
            <button className="icon-btn" onClick={() => setDismissed(version)} aria-label="Later" title="Later (installs when you close the app)">
                <X size={16} />
            </button>
        </div>
    );
}
