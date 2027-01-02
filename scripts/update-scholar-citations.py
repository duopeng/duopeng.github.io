#!/usr/bin/env python3
"""Refresh js/scholar-citations.js from the public Google Scholar profile.

Google Scholar has no API and cannot be queried from a web page, so the site
shows a stored snapshot of its citation counts. This script reads the profile
page once, matches its papers to the publications in index.html by title, and
stores their counts for js/citations.js to display. The counts on the site only
change when this script is run again.

    python3 scripts/update-scholar-citations.py
"""
import datetime
import html
import json
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

USER = 'ak9VmogAAAAJ'
PAGE_SIZE = 100
# Scholar's robots.txt allows the profile page but not paging through it with cstart.
PROFILE = f'https://scholar.google.com/citations?user={USER}&hl=en&pagesize={PAGE_SIZE}'
DOI_PREFIX = 'https://doi.org/'
ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / 'js' / 'scholar-citations.js'

HEADER = '''\
// Google Scholar citation counts for the papers on this page, keyed by DOI.
// Scholar cannot be queried from a browser, so this is a snapshot of the public profile.
// Written by scripts/update-scholar-citations.py. Rerun it instead of editing by hand.
'''


def title_key(title):
    """The page and Scholar write the same title with different case, italics and punctuation."""
    return ''.join(c for c in title.lower() if c.isalnum())


class PublicationTitles(HTMLParser):
    """Collect the DOI and title of every publication link, ignoring commented-out HTML."""

    def __init__(self):
        super().__init__()
        self.titles = {}
        self.doi = None
        self.text = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        href = attrs.get('href') or ''
        if tag == 'a' and 'publication-title' in (attrs.get('class') or '').split() and href.startswith(DOI_PREFIX):
            self.doi = href[len(DOI_PREFIX):].lower()
            self.text = []

    def handle_data(self, data):
        if self.doi:
            self.text.append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.doi:
            self.titles[self.doi] = ''.join(self.text).strip()
            self.doi = None


def page_titles():
    parser = PublicationTitles()
    parser.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
    return parser.titles


def profile_papers():
    with urllib.request.urlopen(PROFILE, timeout=60) as response:
        page = response.read().decode('utf-8', errors='replace')
    papers = []
    for row in re.findall(r'<tr class="gsc_a_tr">(.*?)</tr>', page, flags=re.S):
        title = re.search(r'citation_for_view=[\w-]+:([\w-]+)"[^>]*class="gsc_a_at">(.*?)</a>', row, flags=re.S)
        count = re.search(r'class="gsc_a_ac[^"]*">(\d*)</a>', row)
        if not title or not count:
            continue
        papers.append({
            'id': title.group(1),
            'title': html.unescape(re.sub(r'<[^>]+>', '', title.group(2))),
            # Scholar leaves the cell empty for an uncited paper.
            'count': int(count.group(1) or 0),
            # An asterisk marks a count that includes merged versions Scholar could not confirm.
            'merged': 'class="gsc_a_am"' in row,
        })
    return papers


def main():
    titles = page_titles()
    if not titles:
        sys.exit('No publication titles with a DOI were found in index.html.')
    try:
        papers = profile_papers()
    except OSError as error:
        sys.exit(f'Could not read the Google Scholar profile: {error}')
    if not papers:
        # Keep the last snapshot when Scholar answers with a CAPTCHA or changes its markup.
        sys.exit('No papers were found on the Google Scholar profile page. '
                 'Scholar may be asking for a CAPTCHA, or its page layout changed. Nothing was written.')

    # Scholar can list a preprint and its journal version under one title. Keep the most cited.
    by_title = {}
    for paper in papers:
        key = title_key(paper['title'])
        if key not in by_title or paper['count'] > by_title[key]['count']:
            by_title[key] = paper

    lines, missing, merged = [], [], False
    for doi, title in titles.items():
        paper = by_title.get(title_key(title))
        if not paper:
            missing.append(title)
            continue
        entry = json.dumps({'id': paper['id'], 'count': paper['count']})
        lines.append(f'    {json.dumps(doi)}: {entry}')
        merged = merged or paper['merged']
        print(f"{paper['count']:>6}{'*' if paper['merged'] else ' '} {title}")

    OUTPUT.write_text(
        HEADER
        + 'window.scholarCitations = {\n'
        + f'  "updated": {json.dumps(datetime.date.today().isoformat())},\n'
        + f'  "user": {json.dumps(USER)},\n'
        + '  "papers": {\n' + ',\n'.join(lines) + '\n  }\n'
        + '};\n',
        encoding='utf-8')
    print(f'\nWrote {len(lines)} of {len(titles)} papers to {OUTPUT.relative_to(ROOT)}.')

    if merged:
        print('* Scholar flags this count as including merged versions that may be a different article.')
    if missing:
        print('\nNot matched by title on the Scholar profile (these show no citation count):')
        for title in missing:
            print(f'  - {title}')
    if len(papers) >= PAGE_SIZE:
        print(f'\nThe profile lists {PAGE_SIZE} or more papers and only the {PAGE_SIZE} most cited were read, '
              'so an unmatched paper may simply be further down the profile.')


if __name__ == '__main__':
    main()
