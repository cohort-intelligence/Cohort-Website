# Cohort Website

Static marketing and engineering documentation site for [Cohort](https://github.com/cohort-intelligence/cohort), built with Astro and hosted on GitHub Pages at [cohort-intelligence.github.io](https://cohort-intelligence.github.io/).

## Local Development

Requires Node.js >= 22.23.4 and pnpm 9.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

## Verification & Build

```bash
pnpm format:check
pnpm check
pnpm test
pnpm build
```

## Deployment

- Pull requests and pushes to `main` run [CI](./.github/workflows/ci.yml) (`Test and build`).
- Pushes to `main` automatically run [Deploy Pages](./.github/workflows/deploy.yml), which executes the same verification checks before publishing `web/dist` to GitHub Pages.

## License

Licensed under the [Apache License 2.0](./LICENSE).
