import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

/** Signed out → /login. Signed in but locked → /unlock. */
export default function PrivateRoute({ children }) {
    const { currentUser, isAuthenticated } = useAuth();
    if (!currentUser) return <Navigate to="/login" replace />;
    if (!isAuthenticated) return <Navigate to="/unlock" replace />;
    return children;
}
