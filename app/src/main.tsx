import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/global.css";
import { App } from "./App";
import { Gallery } from "./dev/Gallery";

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable");

// La galerie n'existe qu'en développement (http://localhost:1420/?gallery).
const showGallery =
  import.meta.env.DEV && new URLSearchParams(location.search).has("gallery");

createRoot(root).render(
  <StrictMode>{showGallery ? <Gallery /> : <App />}</StrictMode>,
);
