import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/global.css";
import { FlyoutApp } from "./FlyoutApp";

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable");

createRoot(root).render(
  <StrictMode>
    <FlyoutApp />
  </StrictMode>,
);
