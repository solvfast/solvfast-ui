/** The Showcase map tile: local, bundled, no map host (the published artifact's CSP blocks external tile servers). */
/** One 256×256 grid tile, the same for every z/x/y — a stand-in for a tile server (no network). */
export const LOCAL_GRID_TILE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#eef2f6"/>'
  + '<path d="M0 0H256V256" fill="none" stroke="#b8c4d2" stroke-width="2"/><path d="M0 128H256M128 0V256" fill="none" stroke="#d5dde6" stroke-width="1"/>'
  + '<text x="8" y="20" font-family="sans-serif" font-size="11" fill="#8a97a6">local tile</text></svg>',
)}`;
