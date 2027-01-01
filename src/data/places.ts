export type Place = {
  id: string;
  name: string;
  region: string;
  blurb: string;
  lat: number;
  lon: number;
};

export const PLACES: Place[] = [
  {
    id: "reykjavik",
    name: "Reykjavik",
    region: "Islande",
    blurb: "Port de lave, vent du nord et nuits claires.",
    lat: 64.1466,
    lon: -21.9426,
  },
  {
    id: "paris",
    name: "Paris",
    region: "France",
    blurb: "La Seine, les toits de zinc, la lumière du soir.",
    lat: 48.8566,
    lon: 2.3522,
  },
  {
    id: "santorin",
    name: "Santorin",
    region: "Grèce",
    blurb: "Falaises blanches au-dessus d'une caldeira.",
    lat: 36.3932,
    lon: 25.4615,
  },
  {
    id: "marrakech",
    name: "Marrakech",
    region: "Maroc",
    blurb: "Médina, palmeraie et Atlas au loin.",
    lat: 31.6295,
    lon: -7.9811,
  },
  {
    id: "istanbul",
    name: "Istanbul",
    region: "Turquie",
    blurb: "Le Bosphore entre deux rives.",
    lat: 41.0082,
    lon: 28.9784,
  },
  {
    id: "kyoto",
    name: "Kyoto",
    region: "Japon",
    blurb: "Temples de bois et jardins de mousse.",
    lat: 35.0116,
    lon: 135.7681,
  },
  {
    id: "singapour",
    name: "Singapour",
    region: "Singapour",
    blurb: "Détroit, jardins et port.",
    lat: 1.3521,
    lon: 103.8198,
  },
  {
    id: "newyork",
    name: "New York",
    region: "États-Unis",
    blurb: "L'Hudson, la grille, les lumières jusqu'à l'aube.",
    lat: 40.7128,
    lon: -74.006,
  },
  {
    id: "rio",
    name: "Rio de Janeiro",
    region: "Brésil",
    blurb: "Baie, Pain de Sucre, Atlantique.",
    lat: -22.9068,
    lon: -43.1729,
  },
  {
    id: "machu",
    name: "Machu Picchu",
    region: "Pérou",
    blurb: "Crête andine dans les nuages.",
    lat: -13.1631,
    lon: -72.545,
  },
  {
    id: "lecap",
    name: "Le Cap",
    region: "Afrique du Sud",
    blurb: "Deux océans, la montagne de la Table.",
    lat: -33.9249,
    lon: 18.4241,
  },
  {
    id: "sydney",
    name: "Sydney",
    region: "Australie",
    blurb: "Port de grès et Pacifique au matin.",
    lat: -33.8688,
    lon: 151.2093,
  },
];

export function placeById(id: string | null): Place | undefined {
  if (!id) return undefined;
  return PLACES.find((place) => place.id === id);
}

export function formatCoord(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "O";
  return `${Math.abs(lat).toFixed(1)}° ${ns}   ${Math.abs(lon).toFixed(1)}° ${ew}`;
}

export function matchesQuery(place: Place, query: string): boolean {
  const q = query
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
  if (!q) return true;
  const hay = `${place.name} ${place.region}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return hay.includes(q);
}
