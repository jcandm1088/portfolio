# Portfolio

Static single-page portfolio (HTML, CSS, a small JavaScript file). No build step, framework, backend, analytics or third-party requests. Fonts are self-hosted under the SIL Open Font License.

```
index.html              the page
assets/css/styles.css   design tokens and layout
assets/js/site.js       mobile menu, section highlight, back-to-top, image enlargement
assets/fonts/           Libre Baskerville and Inter (woff2) + licenses
assets/media/           approved screenshots and headshot (WebP, metadata removed)
tools/                  content-fidelity check against the source document
```

## Preview locally

Open `index.html` directly, or serve the folder that contains this repository so the site runs under `/portfolio/` as it will on GitHub Pages:

```bash
cd .. && python3 -m http.server 8000
```

Then visit http://localhost:8000/portfolio/

## Media and publication

`assets/media/` is excluded by `.gitignore` except for the files the author has approved for public display, which are listed there by name. Any new image stays out of the repository until it is approved and added to that list.

## Content check

```bash
python3 tools/extract_source.py "/path/to/source.docx" > /tmp/source.json
node tools/verify_site.js /tmp/source.json http://localhost:8000/portfolio/
```

The check reads the Word document directly. It then compares each paragraph, character for character (whitespace aside), against the text a browser renders, and checks the eight subheadings per entry, the project URLs, internal links and asset availability.
