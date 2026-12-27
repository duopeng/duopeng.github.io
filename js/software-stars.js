(() => {
  const list = document.querySelector('.software-list');
  if (!list) return;

  const day = 24 * 60 * 60 * 1000;
  const snapshotTime = Date.parse(list.dataset.starsAsOf + 'T12:00:00');

  async function getStars(link) {
    const key = 'software.stars:' + link.pathname;
    // The dated snapshot keeps first visits useful if GitHub is rate-limiting requests.
    let result = { count: Number(link.dataset.stars), time: snapshotTime };
    try {
      const cached = JSON.parse(localStorage.getItem(key));
      if (cached && Number.isSafeInteger(cached.count) && cached.time >= snapshotTime) {
        if (Date.now() - cached.time < day) return cached;
        result = cached;
      }
    } catch {
      // Storage is optional.
    }

    try {
      const response = await fetch('https://api.github.com/repos' + link.pathname, {
        referrerPolicy: 'no-referrer'
      });
      if (!response.ok) return result;
      const { stargazers_count: count } = await response.json();
      if (Number.isSafeInteger(count) && count >= 0) {
        result = { count, time: Date.now() };
        localStorage.setItem(key, JSON.stringify(result));
      }
    } catch {
      // Keep the latest known count if the API or local storage is unavailable.
    }
    return result;
  }

  async function showStars(link) {
    const { count, time } = await getStars(link);
    if (!Number.isSafeInteger(count) || Date.now() - time > 30 * day) return;
    const stars = document.createElement('span');
    stars.className = 'tool-stars';
    const date = new Date(time).toLocaleDateString('en', { dateStyle: 'medium' });
    stars.title = count.toLocaleString('en') + (count === 1 ? ' star' : ' stars') + ' on GitHub as of ' + date;
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', stars.title);
    const icon = document.createElement('i');
    icon.className = 'icon-star-outline';
    stars.append(icon, count.toLocaleString('en'));
    link.append(stars);
  }

  async function load() {
    await Promise.all(Array.from(list.querySelectorAll('.tool-repo'), showStars));
    if (window.Waypoint) window.Waypoint.refreshAll();
  }

  // Avoid six API requests for visitors who stay at the top of the page.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: '600px' });
    observer.observe(list);
  } else {
    load();
  }
})();
