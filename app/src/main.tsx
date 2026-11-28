import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/global.css";
import { App } from "./App";
import { Gallery } from "./dev/Gallery";

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable");

// La galerie n'existe qu'en développement (http://localhost:1420/?gallery).
const gallery = import.meta.env.DEV
  ? new URLSearchParams(location.search).get("gallery")
  : null;

createRoot(root).render(
  <StrictMode>
    {gallery !== null ? <Gallery page={gallery} /> : <App />}
  </StrictMode>,
);
