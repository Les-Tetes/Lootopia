#!/usr/bin/env bash
# Builds a PDF from a Markdown document of docs/ (by default the specification).
#
#   bash docs/pdf/build-pdf.sh [source.md] [output.pdf]
#
# Defaults: docs/cahier-des-charges.md -> dist/cahier-des-charges.pdf
# On Windows, run it with Git Bash, not WSL:
#   & "C:\Program Files\Git\bin\bash.exe" docs/pdf/build-pdf.sh
#
# Chain: pandoc (Markdown -> standalone HTML, figures embedded, filters.lua) then
# headless Chrome or Chromium (HTML -> PDF, print stylesheet style.css). When
# Python and pypdf are available, a second pass writes the page numbers in the
# table of contents, then the PDF bookmarks are added (toc-pages.py).
#
# Requirements:
#   - pandoc >= 3 (https://pandoc.org/installing.html,
#     Windows: winget install JohnMacFarlane.Pandoc)
#   - Chrome, Chromium or Edge >= 131 (page numbers use CSS margin boxes).
#     Set CHROME=/path/to/browser if it is not found.
#   - optional: Python 3 with pypdf (pip install pypdf), for the page numbers of
#     the contents and the bookmarks.

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"

source_file="${1:-$repo_root/docs/cahier-des-charges.md}"
if [[ ! -f "$source_file" ]]; then
  echo "Source not found: $source_file" >&2
  exit 1
fi
source_dir="$(cd "$(dirname "$source_file")" && pwd)"
source_name="$(basename "$source_file" .md)"
output_file="${2:-$repo_root/dist/$source_name.pdf}"

# Converts a path for the native Windows programs (pandoc, Chrome) under Git Bash.
native_path() {
  if command -v cygpath >/dev/null 2>&1; then
    cygpath -m "$1"
  else
    printf '%s\n' "$1"
  fi
}

find_chrome() {
  if [[ -n "${CHROME:-}" ]]; then
    printf '%s\n' "$CHROME"
    return
  fi
  local candidate
  for candidate in \
    "/c/Program Files/Google/Chrome/Application/chrome.exe" \
    "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" \
    "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
    "/c/Program Files/Microsoft/Edge/Application/msedge.exe" \
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    "/Applications/Chromium.app/Contents/MacOS/Chromium"; do
    if [[ -x "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return
    fi
  done
  for candidate in google-chrome google-chrome-stable chromium chromium-browser chrome msedge; do
    if command -v "$candidate" >/dev/null 2>&1; then
      command -v "$candidate"
      return
    fi
  done
}

find_python_with_pypdf() {
  local candidate
  for candidate in python3 python; do
    if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import pypdf' >/dev/null 2>&1; then
      printf '%s\n' "$candidate"
      return
    fi
  done
}

if ! command -v pandoc >/dev/null 2>&1; then
  echo "pandoc is missing: see https://pandoc.org/installing.html" >&2
  echo "(Windows: winget install JohnMacFarlane.Pandoc, then reopen the terminal)" >&2
  exit 1
fi

chrome="$(find_chrome)"
if [[ -z "$chrome" ]]; then
  echo "Chrome or Chromium not found: set CHROME=/path/to/browser" >&2
  exit 1
fi

work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT
html_file="$work_dir/$source_name.html"

mkdir -p "$(dirname "$output_file")"
output_file="$(cd "$(dirname "$output_file")" && pwd)/$(basename "$output_file")"

# Prints the HTML document to the PDF given as argument.
print_pdf() {
  "$chrome" \
    --headless \
    --disable-gpu \
    --no-first-run \
    --no-pdf-header-footer \
    --user-data-dir="$(native_path "$work_dir/chrome-profile")" \
    --print-to-pdf="$(native_path "$1")" \
    "file:///$(native_path "$html_file" | sed 's|^/||')" 2>/dev/null
  if [[ ! -s "$1" ]]; then
    echo "Chrome did not write the PDF." >&2
    exit 1
  fi
}

echo "pandoc: $source_file -> HTML"
# Run from the source folder so that relative figure paths (figures/*.svg) resolve.
(
  cd "$source_dir"
  pandoc "$(basename "$source_file")" \
    --from markdown \
    --to html5 \
    --standalone \
    --embed-resources \
    --resource-path . \
    --template "$(native_path "$script_dir/template.html")" \
    --css "$(native_path "$script_dir/style.css")" \
    --lua-filter "$(native_path "$script_dir/filters.lua")" \
    --toc \
    --toc-depth 2 \
    --output "$(native_path "$html_file")"
)

echo "Chrome: HTML -> $output_file"
print_pdf "$output_file"

python="$(find_python_with_pypdf)"
if [[ -n "$python" ]]; then
  echo "Contents: page numbers and bookmarks"
  toc_pages() {
    "$python" "$(native_path "$script_dir/toc-pages.py")" \
      "$1" "$(native_path "$output_file")" "$(native_path "$html_file")"
  }
  toc_pages number
  print_pdf "$output_file"
  toc_pages outline
else
  echo "No page numbers in the contents nor bookmarks: install pypdf (pip install pypdf)." >&2
fi

echo "PDF ready: $output_file"
