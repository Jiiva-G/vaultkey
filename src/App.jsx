import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { VaultProvider } from './contexts/VaultContext';
import { ToastProvider } from './contexts/ToastContext';
import { SettingsProvider } from './contexts/SettingsContext';
import PrivateRoute from './components/layout/PrivateRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import { Spinner } from './components/common/ui';
import UpdateBanner from './components/common/UpdateBanner';

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Recover = lazy(() => import('./pages/Recover'));
const Unlock = lazy(() => import('./pages/Unlock'));
const Dashboard = lazy(() => import('./pages/Dashboard'));

const PageLoader = () => (
    <div className="center-screen"><Spinner size={28} /></div>
);

export default function App() {
    return (
        <BrowserRouter>
            <SettingsProvider>
                <ToastProvider>
                    <AuthProvider>
                        <VaultProvider>
                            <ErrorBoundary>
                                <Suspense fallback={<PageLoader />}>
                                    <Routes>
                                        <Route path="/" element={<Home />} />
                                        <Route path="/login" element={<Login />} />
                                        <Route path="/register" element={<Register />} />
                                        <Route path="/recover" element={<Recover />} />
                                        <Route path="/unlock" element={<Unlock />} />
                                        <Route path="/vault" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
                                        <Route path="/dashboard" element={<Navigate to="/vault" replace />} />
                                        <Route path="*" element={<Navigate to="/" replace />} />
                                    </Routes>
                                </Suspense>
                                <UpdateBanner />
                            </ErrorBoundary>
                        </VaultProvider>
                    </AuthProvider>
                </ToastProvider>
            </SettingsProvider>
        </BrowserRouter>
    );
}
