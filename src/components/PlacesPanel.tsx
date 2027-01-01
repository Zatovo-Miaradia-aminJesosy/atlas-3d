import { useEffect, useMemo } from "react";
import { Pause, Play, Search } from "lucide-react";
import { formatCoord, matchesQuery, placeById, PLACES } from "@/data/places";
import { useGlobe } from "@/lib/globe-store";

export function PlacesPanel() {
  const selectedId = useGlobe((state) => state.selectedId);
  const hoverId = useGlobe((state) => state.hoverId);
  const query = useGlobe((state) => state.query);
  const autoEnabled = useGlobe((state) => state.autoEnabled);
  const select = useGlobe((state) => state.select);
  const setHover = useGlobe((state) => state.setHover);
  const setQuery = useGlobe((state) => state.setQuery);
  const setAuto = useGlobe((state) => state.setAuto);
  const clearSelection = useGlobe((state) => state.clearSelection);

  const selected = placeById(selectedId);
  const visible = useMemo(() => PLACES.filter((place) => matchesQuery(place, query)), [query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearSelection();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearSelection]);

  useEffect(() => {
    if (!selectedId) return;
    document.getElementById(`place-${selectedId}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  return (
    <aside className="panel" aria-label="Lieux mis en avant">
      <div className="handle" aria-hidden="true" />
      <div className="panel-head">
        <div className="brand">
          <p className="eyebrow">Atlas nocturne</p>
          <h1>Orbite</h1>
        </div>
        <button
          type="button"
          className="auto-toggle"
          aria-pressed={autoEnabled}
          onClick={() => setAuto(!autoEnabled)}
        >
          {autoEnabled ? <Pause strokeWidth={1.75} /> : <Play strokeWidth={1.75} />}
          {autoEnabled ? "Pause" : "Lecture"}
        </button>
      </div>

      <div className="detail">
        {selected ? (
          <div className="detail-body" key={selected.id}>
            <p className="detail-kicker">{selected.region}</p>
            <h2>{selected.name}</h2>
            <p>{selected.blurb}</p>
            <p className="coords">{formatCoord(selected.lat, selected.lon)}</p>
          </div>
        ) : (
          <div className="detail-body">
            <p className="detail-kicker">Douze lieux</p>
            <h2>Choisissez un point</h2>
            <p>Le globe tourne seul. Saisissez-le pour l’arrêter, touchez un lieu pour le centrer.</p>
          </div>
        )}
      </div>

      <label className="search">
        <Search strokeWidth={1.75} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="Rechercher un lieu"
          aria-label="Rechercher un lieu"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <ul className="list">
        {visible.length === 0 ? (
          <li className="empty">Aucun lieu pour cette recherche.</li>
        ) : (
          visible.map((place) => {
            const active = place.id === selectedId;
            const hover = place.id === hoverId;
            return (
              <li key={place.id} id={`place-${place.id}`}>
                <button
                  type="button"
                  className={`place-btn${active ? " is-selected" : ""}${hover ? " is-hover" : ""}`}
                  aria-pressed={active}
                  onClick={() => select(place.id)}
                  onMouseEnter={() => setHover(place.id)}
                  onMouseLeave={() => {
                    if (useGlobe.getState().hoverId === place.id) setHover(null);
                  }}
                  onFocus={() => setHover(place.id)}
                  onBlur={() => {
                    if (useGlobe.getState().hoverId === place.id) setHover(null);
                  }}
                >
                  <span>
                    <span className="place-name">{place.name}</span>
                    <span className="place-region">{place.region}</span>
                  </span>
                  <span className="place-dot" aria-hidden="true" />
                </button>
              </li>
            );
          })
        )}
      </ul>
      <p className="hint">Glissez pour tourner. La rotation reprend quelques secondes après.</p>
    </aside>
  );
}
