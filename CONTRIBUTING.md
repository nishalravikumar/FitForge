# Contributing to FitForge

Thanks for helping. Bug reports, ideas, translations and code are all welcome.

## Reporting a bug or asking for a feature

Open an **Issue** and pick a template. For bugs, say what you did, what you expected and what happened, plus your
phone model and Android version. Screenshots help. **Never attach a backup file or anything with your own health data.**

## Making a change

1. Fork the repository and create a branch, e.g. `feature/meal-reminders`.
2. `npm install`, then make your change.
3. Run the checks before you open a pull request:

   ```
   npm run typecheck
   npm test
   ```

4. Open a pull request that explains what changed and why. Screenshots for anything you can see on screen, please.

GitHub then runs the same checks automatically (the **Checks** workflow) and builds a test APK of your branch, which
reviewers can download from the run's **Summary → Artifacts** and install to try your change. When a change is merged
into `main`, the [web demo](https://nishalravikumar.github.io/FitForge/) updates by itself.

## Ground rules

These keep FitForge what it is. Pull requests that break them can't be merged:

- **Offline and private.** No internet access, analytics, ads, accounts or cloud sync. The `INTERNET` permission stays
  blocked in `app.json`. Everything the user enters stays on their phone.
- **No new permission without a clear reason** in the pull request.
- **Validate stored data.** Anything new that is saved must be added to `src/local/store.ts` (the `DB` type, `KEYS`,
  `empty()` and `cleanBackup`), so backups and wipes include it and a bad backup file can't break the app.
- **Translate screen text.** New text shown to users needs an entry in every file in `src/i18n/` (10 languages).
  If you can't translate, add the English text and say so in the pull request, and someone can help.
- **Food IDs come from list order.** Add new foods at the **end** of `SECTIONS` in `src/local/catalog/foods.ts`,
  never in the middle, or existing users' logs would point at the wrong foods.
- **Only assets you may share.** New pictures, 3D models, sounds or datasets must be your own work or under a licence
  that allows redistribution (MIT, Apache-2.0, CC0, CC-BY…). Add them to `THIRD_PARTY_NOTICES.md` with the licence text.
  No characters, logos or images from other apps, games or brands.
- **New libraries need their notices.** After adding or updating an npm dependency, refresh the in-app licence list
  (Profile → Open-source licences) with `tools/make-licences.cjs` (instructions at the top of that file), and say in
  the pull request which licence the library has. Only permissive licences (MIT, BSD, Apache-2.0, ISC…) can be added.
- **Tests for logic.** Changes to `src/local/` (calculations, storage, the scanner's matching) should come with a test
  in `tests/logic.test.cjs`.

## Where to start

See "How it is put together" in the README. Screens are in `src/screens/`, shared pieces in `src/components/`, and all
data and calculations in `src/local/`. Screens never talk to a network: they call `api('/path')`, which
`src/local/router.ts` answers on the phone.

By contributing you agree that your contribution is licensed under the MIT licence of this project.
