# Contributing to Agros

Thank you for helping. Corrections from people who farm or advise farmers are worth the most.

## Start

```bash
npm install
npm run dev      # http://localhost:5173, no key needed
npm test
npm run build
```

`npm test` and `npm run build` must both pass. Use Node 20 or newer for the full tests. [AGENTS.md](../AGENTS.md) holds the project's rules and says
where everything goes.

## Rules that are not negotiable

- **No invented facts.** A crop step, threshold, price or place needs a source that was opened, with its link and date.
- **No doses.** Agros never states a pesticide or fertiliser dose of its own.
- **Say what a number is.** Measured, modelled and sample values carry different labels.
- **Keep the weak results.** Never lower a test's floor to make it pass, and never train on a test photo.
- **Bangla first.** Every sentence a farmer sees needs natural Bangladeshi Bangla and English.
- **No secrets and no real people's details** in the repository.

## A change

1. Open an issue first if the change is large.
2. Put calculations in `src/engine/` with a test, and add a new test file to the `test` list in `package.json`.
3. Say in the pull request what a farmer or officer will notice.
