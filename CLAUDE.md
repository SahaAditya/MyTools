# Working on MyTools

## Change workflow (required)

- Never push directly to `main`. Pushing to `main` deploys the live site.
- Put every change on its own branch, push it, and open a pull request against `main`.
- Only the repository owner merges pull requests. Do not merge or approve them yourself.

## Checks before opening a PR

- Run `npm run build` (type-check + production build) and make sure it passes.
- For changes to tools or the app shell, run the end-to-end test (see README → Testing).
