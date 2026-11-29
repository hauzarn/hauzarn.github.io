# Mohau Ramasedi, a gallery of work

A portfolio hung like a gallery. Each project gets its own artwork, a wall label, and an exhibit page where every claim traces back to the project's own repository.

## How it works

- `projects.yml` is the manifest: which repos hang, in which room, with what words. New repos never appear on their own.
- `scripts/fetch.mjs` asks the GitHub API for each repo's last push date, visibility and homepage, and writes `data/repos.json`.
- `scripts/build.mjs` checks the manifest and writes the static site to `dist/`. If any label or ladder rung cites no fact, cites a missing fact, or contains an em or en dash, the build stops.
- `scripts/art.mjs` paints the artwork into `art/`. It only needs to run when a work is added or a painting changes, and its output is committed.
- `.github/workflows/deploy.yml` runs the tests, the fetch and the build on every push to `main` and every night at 03:17 Johannesburg time, then deploys to GitHub Pages. If the fetch fails, nothing deploys and the live site keeps its last good version.

Fonts (Bodoni Moda, Atkinson Hyperlegible) and GSAP are served from the site itself. Nothing loads from a third party.

## Run it locally

```sh
npm install
npm test
npm run build
npm run serve      # http://localhost:8080
```

Without a token, `npm run fetch` keeps the committed `data/repos.json`.

## One-time setup on GitHub

1. Create an empty public repo called `hauzarn.github.io` and push this folder to `main`.
2. Create a fine-grained personal access token: resource owner `hauzarn`, only the repos listed in `projects.yml`, permissions Metadata: read and Contents: read. Set an expiry and a calendar reminder to renew it.
3. In the new repo, Settings, Secrets and variables, Actions: add the token as `PORTFOLIO_TOKEN`.
4. Settings, Pages: set Source to GitHub Actions.
5. Actions tab: run "Build and deploy" once. The site appears at https://hauzarn.github.io.

## Adding a work

1. Add an entry to `projects.yml`. Write the facts first, from the repo's README, then the label and the three ladder rungs, citing fact ids.
2. Add a painting function for the slug in `scripts/art.mjs` and run `npm run art your-slug`.
3. Add the repo to the token's repository list if it is private.
4. `npm test && npm run build`, then push.

## Rules for the words

See `portfolio-brief.md`. In short: UK English, no em dashes, sell who the work lets someone be, and never claim anything the repo cannot back up. Private repos show no code link. Client work stays out unless Mohau says otherwise.
