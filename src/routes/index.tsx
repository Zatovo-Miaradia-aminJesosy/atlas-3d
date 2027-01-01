import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PlacesPanel } from "@/components/PlacesPanel";

const globeImport: Promise<{ default: ComponentType }> | null =
  typeof window === "undefined" ? null : import("@/components/globe/GlobeCanvas");

const GlobeCanvas = lazy(() => globeImport ?? import("@/components/globe/GlobeCanvas"));

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <main className="stage">
      {ready ? (
        <Suspense fallback={<div className="canvas-wrap" />}>
          <GlobeCanvas />
        </Suspense>
      ) : (
        <div className="canvas-wrap" />
      )}
      <div className="vignette" aria-hidden="true" />
      <PlacesPanel />
    </main>
  );
}
