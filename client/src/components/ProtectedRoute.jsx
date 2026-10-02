import { Navigate } from "react-router-dom";
import { useAuth } from "@/auth/useAuth";
import { FullPageSpinner } from "@/components/states";

export function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }

  return children;
}
