import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          Verifying session...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles?.length && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-900/60 dark:bg-amber-950/30">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600 dark:text-amber-400" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
          Access Restricted
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Your current role (<strong className="capitalize">{user.roleLabel || user.role}</strong>) does not have permission to view this section. Required: {allowedRoles.join(' or ')}.
        </p>
      </div>
    );
  }

  return children;
}
