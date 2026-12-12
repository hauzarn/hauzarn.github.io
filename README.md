# Mohau Ramasedi, portfolio

Static portfolio at https://hauzarn.github.io.

- `projects.yml`: the projects, their summaries and labels, and the facts behind them. `featured: true` puts a project in the large cards at the top.
- `shots/`: project screenshots. Add one with a `screenshot` entry in `projects.yml`; a `.jpg` needs a half-width `-small.jpg` copy beside it. Projects without one show their illustration from `art/`.
- `scripts/build.mjs`: validates the manifest and writes `dist/`.
- `scripts/fetch.mjs`: refreshes `data/repos.json` from GitHub. Needs two secrets: `PORTFOLIO_TOKEN` (fine-grained, Metadata read-only) and `PORTFOLIO_REPOS` (JSON map of slug to owner/repo).
- `.github/workflows/deploy.yml`: test, fetch, build and deploy on push and nightly. Any failure leaves the live site as it was.

```sh
npm install && npm test && npm run build && npm run serve
```
