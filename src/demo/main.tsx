/**
 * 独立演示入口：把真实页面组件挂到 #root，固定走内存 mock，无后端、无登录、无任何外部请求。
 * 打开方式：npm ci && npm run demo（等价于 vite --open /demo.html）。
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "tdesign-react/es/style/index.css";
import { ExpiringLeasesPage } from "../pages/sales/leases/expiring";
import "./demo.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="demo-main">
      <ExpiringLeasesPage />
    </main>
  </StrictMode>,
);
