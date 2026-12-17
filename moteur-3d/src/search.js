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

// Keep the order of the stacks when looking inside an existing program.
// In the catalogue, a block's own name beats a mention in another example.
export function matchingBlocks(entries, query, keepOrder = false) {
  const words = searchTerms(query);
  if (!words.length) return entries;
  const term = words.join(' ');
  const groups = [[], [], [], []];
  for (const entry of entries) {
    const label = normalizeSearch(entry.label);
    const title = normalizeSearch(entry.title ?? '');
    const name = title + ' ' + label;
    if (!words.every((word) => name.includes(word) || entry.keywords?.includes(word))) continue;
    if (keepOrder || title === term || label === term) groups[0].push(entry);
    else if (label.startsWith(term) || title.startsWith(term)) groups[1].push(entry);
    else if (words.every((word) => name.includes(word))) groups[2].push(entry);
    else groups[3].push(entry);
  }
  return groups.flat();
}
