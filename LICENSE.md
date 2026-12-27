# License

**Code** (everything under `packages/`, `apps/`, `scripts/`, `eval/`, `docs/`): © 2026 AngryKiwiWithLegs. All rights reserved.

The source is public so that it can be read. That is not permission to copy, modify, redistribute or use it commercially; for any of those, ask the owner first. Installing and using the app as released by the owner is fine. (Decided 2026-12-27.)

**Word lists** (`content/wordlists/`): the New General Service List is used
under **CC BY-SA 4.0**. Two obligations come with it and are not optional:
attribution (recorded in `content/wordlists/README.md`, in `ngsl.json` itself,
and in the `source` field of every asset generated from it), and share-alike —
if a *derivative of the list* is distributed, that derivative must carry the
same licence. Note the scope: share-alike attaches to the word list and lists
derived from it (including `ngsl-gaps.json`), **not** to this repository's code
and not to the pictures, which are separately licensed. Keep them separable, and
do not fold NGSL-derived word data into a file that claims a different licence.

**Content** (everything under `content/packs/`): licensed per asset, not blanket. Every `Asset.source` records an `origin`, `license`, and optional `author` (see `packages/core/src/types.ts`'s `AssetSource`), and `scripts/import-pack.ts` refuses to import a picture with no `license` value at all. That is a *recorded claim*, not a verified one — `docs/product-plan.md` is explicit that an existing tutor's image library's authorization status must be checked item by item before any use outside the tutor-learner pairs it was made for. Treat every asset's `review` field as the tracker for that: `'pending'` means not yet checked, `'approved'` means a human confirmed it, `'rejected'` means it failed the check and should not ship.
