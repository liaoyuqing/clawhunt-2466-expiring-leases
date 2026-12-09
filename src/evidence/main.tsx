import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "tdesign-react/es/style/index.css";
import "./evidence.css";
import { EvidenceBoard } from "./EvidenceBoard";

const panel = new URLSearchParams(window.location.search).get("panel") ?? "main";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EvidenceBoard panel={panel} />
  </StrictMode>,
);
