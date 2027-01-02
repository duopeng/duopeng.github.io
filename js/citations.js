// Google Scholar cannot be queried from a browser, so the counts come from the snapshot
// in js/scholar-citations.js, keyed by DOI. A paper can appear in more than one section.
(function () {
  const scholar = window.scholarCitations;
  if (!scholar) return;

  const prefix = 'https://doi.org/';
  // Noon keeps the date from shifting by a day in time zones behind UTC.
  const asOf = new Date(scholar.updated + 'T12:00:00').toLocaleDateString('en', { dateStyle: 'medium' });

  function citationFor(doi) {
    const paper = scholar.papers[doi.toLowerCase()];
    if (!paper) return null;
    const count = paper.count.toLocaleString('en');
    return {
      count,
      text: count + (paper.count === 1 ? ' citation' : ' citations'),
      url: 'https://scholar.google.com/citations?view_op=view_citation&hl=en&user=' + scholar.user +
        '&citation_for_view=' + scholar.user + ':' + paper.id
    };
  }

  document.querySelectorAll('.publication-title, a[data-citations]').forEach(paper => {
    const citation = paper.href.startsWith(prefix) && citationFor(paper.href.slice(prefix.length));
    if (!citation) return;
    const link = document.createElement('a');
    link.href = citation.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = citation.text;
    // The count is a snapshot, so say when it was taken, like the GitHub star counts.
    link.title = citation.text + ' on Google Scholar as of ' + asOf;
    if (paper.hasAttribute('data-citations')) {
      paper.after(link);
    } else {
      link.append(' on Google Scholar');
      paper.parentElement.querySelector('.publication-meta').append(link);
    }
  });

  // A count quoted in running text names its paper by DOI. It keeps the number written
  // in the page when the snapshot does not include that paper.
  document.querySelectorAll('[data-citation-count]').forEach(quote => {
    const citation = citationFor(quote.dataset.citationCount);
    if (citation) quote.textContent = citation.count;
  });
})();
