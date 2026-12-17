// Treat straight and curly apostrophes alike, including on French keyboards.
export function normalizeSearch(value) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .trim();
}

export function searchTerms(value) {
  return normalizeSearch(value).split(/\s+/).filter(Boolean);
}
