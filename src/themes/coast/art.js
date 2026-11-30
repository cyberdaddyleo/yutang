// Scene-only materials. Catalog images remain unchanged in the guide/bucket UI.
// The terrain contains no main-sea waterline, foam or collectible creatures.
const root = `${import.meta.env?.BASE_URL || '/'}assets/coast/art-reference-v2/`;
export const COAST_ART = Object.freeze({
  terrain: `${root}terrain-clean.webp`,
  seabed: `${root}terrain.webp`,
  surface: `${root}water.webp`,
});
// v6 "lagoon" look. `terrain` above still supplies the registered rock alpha
// for habitat/collision; this plate only changes what is painted. `bed` is
// the dry scene (sand, reefs, palm shade); `relief` carries reef height,
// offshore hollows and reef coverage for the water shader.
const lagoon = `${import.meta.env?.BASE_URL || '/'}assets/coast/art-v6/`;
export const LAGOON_ART = Object.freeze({
  bed: `${lagoon}bed.webp`,
  relief: `${lagoon}relief.png`,
});
