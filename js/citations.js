// A paper can appear in multiple sections. Request each DOI only once.
(async function () {
  const prefix = 'https://doi.org/';
  const papers = new Map();
  document.querySelectorAll('.publication-title, a[data-citations]').forEach(link => {
    if (link.href.startsWith(prefix)) {
      papers.set(link, link.href.slice(prefix.length).toLowerCase());
    }
  });
  if (!papers.size) return;

  const cacheKey = 'publications.openalex.v1';
  const maxAge = 24 * 60 * 60 * 1000;
  const dois = new Set(papers.values());
  // Counts quoted in running text name their paper by DOI.
  const quoted = document.querySelectorAll('[data-citation-count]');
  quoted.forEach(quote => dois.add(quote.dataset.citationCount.toLowerCase()));
  const filter = 'doi:' + Array.from(dois).join('|');

  async function getCounts() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey));
      if (cached && cached.filter === filter && Date.now() - cached.time < maxAge) {
        return cached.counts;
      }
    } catch {
      // The page also works when browser storage is disabled.
    }

    const params = new URLSearchParams({
      filter,
      select: 'id,doi,locations,cited_by_count',
      per_page: dois.size
    });
    const response = await fetch('https://api.openalex.org/works?' + params, { referrerPolicy: 'no-referrer' });
    if (!response.ok) return {};

    const { results } = await response.json();
    const counts = {};
    for (const work of results) {
      // OpenAlex may merge preprints and list the requested DOI as an alternate location.
      const urls = [work.doi, ...(work.locations || []).map(location => location.landing_page_url)];
      for (const url of urls) {
        if (!url || !url.startsWith(prefix)) continue;
        const doi = url.slice(prefix.length).toLowerCase();
        if (dois.has(doi)) counts[doi] = { id: work.id, count: work.cited_by_count };
      }
    }
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ filter, time: Date.now(), counts }));
    } catch {
      // Storage is optional.
    }
    return counts;
  }

  const counts = await getCounts().catch(() => ({}));
  for (const [paper, doi] of papers) {
    const citation = counts[doi];
    if (!citation || !Number.isSafeInteger(citation.count) || citation.count < 0) continue;
    if (!/^https:\/\/openalex\.org\/W\d+$/.test(citation.id)) continue;
    const link = document.createElement('a');
    link.href = citation.id;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = citation.count.toLocaleString('en') + (citation.count === 1 ? ' citation' : ' citations');
    if (paper.hasAttribute('data-citations')) {
      link.title = 'View citations on OpenAlex';
      paper.after(link);
    } else {
      link.append(' on OpenAlex');
      paper.parentElement.querySelector('.publication-meta').append(link);
    }
  }
  // A quoted count keeps the number written in the page unless a fresh one arrives.
  for (const quote of quoted) {
    const citation = counts[quote.dataset.citationCount.toLowerCase()];
    if (citation && Number.isSafeInteger(citation.count) && citation.count >= 0) {
      quote.textContent = citation.count.toLocaleString('en');
    }
  }
  if (window.Waypoint) window.Waypoint.refreshAll();
})();
