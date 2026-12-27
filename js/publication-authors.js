(() => {
  // Keep the first, last and highlighted authors, including their role markers.
  function authorLists(line) {
    const names = line.innerHTML.replace(/…/g, '...').split(', ');
    const lists = new Set([names.join(', ')]);
    for (let n = names.length - 1; n >= 2; n--) {
      const left = Math.ceil(n / 2);
      const right = names.length - Math.floor(n / 2);
      const list = names
        .map((name, i) => i < left || i >= right || name.includes('<strong>') ? name : '...')
        .filter((name, i, all) => name !== '...' || all[i - 1] !== '...')
        .join(', ');
      lists.add(list);
    }
    return Array.from(lists, html => {
      const span = document.createElement('span');
      span.innerHTML = html;
      return span;
    });
  }

  const rows = Array.from(document.querySelectorAll('.publication-authors'), line => ({
    line,
    fullText: line.textContent,
    lists: authorLists(line)
  }));

  function fitAuthors() {
    // Measure the actual typeset names together, including bold text and superscripts.
    for (const { line, lists } of rows) {
      line.replaceChildren(...lists);
    }
    const choices = rows.map(({ line, lists }) => {
      const width = line.clientWidth;
      return lists.find(item => item.getBoundingClientRect().width <= width) || lists[lists.length - 1];
    });
    rows.forEach(({ line, fullText }, i) => {
      const choice = choices[i];
      line.title = choice === line.firstElementChild ? '' : fullText;
      line.replaceChildren(choice);
    });
  }

  fitAuthors();
  document.fonts.ready.then(fitAuthors);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(fitAuthors);
    rows.forEach(({ line }) => observer.observe(line));
  } else {
    window.addEventListener('resize', fitAuthors);
  }
})();
