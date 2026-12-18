"""Page numbers and bookmarks of the table of contents (docs/pdf/build-pdf.sh).

    python toc-pages.py number  first-pass.pdf document.html
    python toc-pages.py outline final.pdf      document.html

Chrome writes a named destination for each heading that the table of contents
links to; this script reads the page of each one in the PDF.
- number: writes the page as a data-page attribute on the matching link of the
  table of contents (HTML), which the stylesheet displays; the document is then
  printed again.
- outline: adds the PDF bookmarks, built from the same table of contents
  (Chrome's own outline repeats some headings).
Requires pypdf (pip install pypdf).
"""

import re
import sys
from html import unescape
from html.parser import HTMLParser
from urllib.parse import unquote

from pypdf import PdfReader, PdfWriter


def destination_pages(reader):
    # pypdf returns the names as PDF names ("/contexte"), percent-encoded by Chrome.
    return {
        unquote(name.lstrip("/")): reader.get_destination_page_number(destination)
        for name, destination in reader.named_destinations.items()
    }


def toc_bounds(html):
    start = html.index('<nav class="sommaire">')
    return start, html.index("</nav>", start)


class TocParser(HTMLParser):
    """Reads the entries of the table of contents: (level, target id, title)."""

    def __init__(self):
        super().__init__()
        self.level = 0
        self.entries = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag == "ul":
            self.level += 1
        elif tag == "a":
            target = dict(attrs).get("href", "")
            self.current = [self.level, target.removeprefix("#"), ""]

    def handle_endtag(self, tag):
        if tag == "ul":
            self.level -= 1
        elif tag == "a" and self.current:
            self.current[2] = " ".join(self.current[2].split())
            self.entries.append(tuple(self.current))
            self.current = None

    def handle_data(self, data):
        if self.current:
            self.current[2] += data


def number(pdf_path, html_path):
    pages = destination_pages(PdfReader(pdf_path))
    with open(html_path, encoding="utf-8") as file:
        html = file.read()
    start, end = toc_bounds(html)

    def add_page(match):
        page = pages.get(unescape(match.group(1)))
        if page is None:
            return match.group(0)
        return f'{match.group(0)} data-page="{page + 1}"'

    toc = re.sub(r'href="#([^"]+)"', add_page, html[start:end])
    with open(html_path, "w", encoding="utf-8") as file:
        file.write(html[:start] + toc + html[end:])


def outline(pdf_path, html_path):
    writer = PdfWriter(clone_from=pdf_path)
    pages = destination_pages(writer)
    with open(html_path, encoding="utf-8") as file:
        html = file.read()
    start, end = toc_bounds(html)
    parser = TocParser()
    parser.feed(html[start:end])

    parents = {}
    for level, target, title in parser.entries:
        page = pages.get(unescape(target))
        if page is not None:
            parents[level] = writer.add_outline_item(title, page, parent=parents.get(level - 1))
    writer.page_mode = "/UseOutlines"
    writer.write(pdf_path)


def main():
    action, pdf_path, html_path = sys.argv[1:4]
    {"number": number, "outline": outline}[action](pdf_path, html_path)


if __name__ == "__main__":
    main()
