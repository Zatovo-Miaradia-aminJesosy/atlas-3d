import { createRoot } from "react-dom/client";
import GlobeCanvas from "@/components/globe/GlobeCanvas";
import { PlacesPanel } from "@/components/PlacesPanel";
import "../src/styles.css";

createRoot(document.getElementById("root")!).render(
  <main className="stage">
    <GlobeCanvas />
    <div className="vignette" aria-hidden="true" />
    <PlacesPanel />
  </main>,
);
