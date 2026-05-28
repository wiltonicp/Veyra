import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSessionStore } from "@veyra/state";

export function AuthGate() {
  const location = useLocation();
  const session = useSessionStore((state) => state.session);
  const bootstrapped = useSessionStore((state) => state.bootstrapped);

  if (!bootstrapped) {
    return <main className="route-loading">正在加载你的媒体库...</main>;
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
