import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.error('Uncaught error:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="center-screen">
                    <div className="card card-narrow text-center">
                        <h1 className="h2">Something went wrong</h1>
                        <p className="text-2 mt-2">PassManager hit an unexpected error. Your vault data is safe. Reload to continue.</p>
                        <button className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
                            Reload PassManager
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
