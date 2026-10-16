# License

**Code** (everything under `packages/`, `apps/`, `scripts/`, `eval/`, `docs/`): © the project owner, all rights reserved for now. No open-source license has been chosen yet — this file exists so that absence is a recorded, deliberate state rather than an oversight. `docs/product-plan.md`'s own copyright-and-licensing section (Copyright and content safety) leaves the question open pending a decision by the project owner; this project is not yet published or distributed outside the tutor/learner pairs it was built for, so an open-source choice is not urgent, but it should not default to "none decided" forever. When ready to decide, common options for a project like this:

- **MIT / Apache-2.0** — if the goal is wide reuse by other tutors or developers.
- **AGPL-3.0** — if the goal is wide reuse while requiring any hosted fork to stay open.
- **All rights reserved (status quo)** — if the project stays private to its own deployments.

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
