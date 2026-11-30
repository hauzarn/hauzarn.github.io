# Mohau Ramasedi, a gallery of work

Static portfolio at https://hauzarn.github.io.

- `projects.yml`: the works, their labels and the facts behind them.
- `scripts/build.mjs`: validates the manifest and writes `dist/`.
- `scripts/fetch.mjs`: refreshes `data/repos.json` from GitHub. Needs two secrets: `PORTFOLIO_TOKEN` (fine-grained, Metadata read-only) and `PORTFOLIO_REPOS` (JSON map of slug to owner/repo).
- `.github/workflows/deploy.yml`: test, fetch, build and deploy on push and nightly. Any failure leaves the live site as it was.

```sh
npm install && npm test && npm run build && npm run serve
```
