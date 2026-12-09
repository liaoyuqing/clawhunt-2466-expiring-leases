import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "tdesign-react/es/style/index.css";
import { ExpiringLeasesPage } from "./pages/sales/leases/expiring";
import "./styles/app.css";

function Shell() {
  return (
    <div className="app-shell">
      <aside className="app-sider">
        <div className="app-logo">会所运营工作台</div>
        <nav className="app-nav">
          <a className="app-nav__item app-nav__item--active" href="/sales/leases/expiring">
            到期租约
          </a>
          <a className="app-nav__item" href="/sales/contracts">
            合同管理
          </a>
          <a className="app-nav__item" href="/sales/members">
            会员档案
          </a>
        </nav>
      </aside>
      <main className="app-main">
        <ExpiringLeasesPage />
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);
