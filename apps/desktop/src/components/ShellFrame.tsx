import { NavLink, Outlet } from "react-router-dom";
import { Search, Settings2, Wifi } from "lucide-react";
import { BootStatus } from "@/components/BootStatus";
import { useBootstrapSession } from "@/features/auth/useBootstrapSession";
import { useSessionStore } from "@veyra/state";

export function ShellFrame() {
  useBootstrapSession();
  const serverName = useSessionStore((state) => state.serverName);

  return (
    <div className="app-shell">
      <div className="grain" />
      <div className="backdrop-orb" />
      <header className="topbar">
        <div className="brand-block">
          <div className="brand">
            <img src="/veyra.png" alt="Veyra" className="brand-logo" />
            <span>VEYRA</span>
          </div>
          <div className="brand-subtitle">影院风格 Emby 客户端</div>
          <BootStatus />
        </div>
        <nav className="topbar-nav">
          <NavLink
            className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            to="/library"
          >
            媒体库
          </NavLink>
        </nav>
        <div className="topbar-actions">
          <button className="icon-button" aria-label="search">
            <Search size={18} />
          </button>
          <button className="status-pill">
            <Wifi size={16} />
            {serverName}
          </button>
          <button className="icon-button" aria-label="settings">
            <Settings2 size={18} />
          </button>
          <button className="avatar">RY</button>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
