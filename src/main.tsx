import React from "react";
import ReactDOM from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import "./index.css";
import App from "./App";

// Dev-only: `?still` renders every animation at its end state (used for screenshots
// from a background tab where requestAnimationFrame is throttled).
if (import.meta.env.DEV && new URLSearchParams(location.search).has("still")) {
  MotionGlobalConfig.skipAnimations = true;
  const mm = window.matchMedia.bind(window);
  window.matchMedia = (q: string) => {
    const m = mm(q);
    if (q.includes("prefers-reduced-motion")) Object.defineProperty(m, "matches", { value: true });
    return m;
  };
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
