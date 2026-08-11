import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GameApp } from "./game-app";
import "./globals.css";

const container = document.getElementById("root");

if (!container) {
  throw new Error("Missing application root element.");
}

createRoot(container).render(
  <StrictMode>
    <GameApp />
  </StrictMode>,
);
