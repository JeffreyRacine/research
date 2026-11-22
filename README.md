# Jeffrey S. Racine Research

This repository contains the Quarto website for research pointers, book companion materials, and software links.

The rendered site is served from `docs/` by GitHub Pages.

Keep this site corpus-first: books, public companion resources, package links, and teaching-material request guidance. Package examples and snippets belong on the Gallery site.

## Cross-site synchronization contract

The Research site and the [Gallery of Code](../Gallery_website/README.md) are
companion public surfaces. Any change to current `np`, `npRmpi`, or `crs`
release versions or dates, canonical package and repository links, package
interface guidance, package-reach labels, or shared analytics/privacy wording
must be reviewed in both repositories in the same maintenance tranche. Record
an explicit no-change finding when the companion site does not require an edit.

The canonical current-release values live in `_variables.yml` in both
repositories. Keep those files byte-for-byte identical. Historical release and
migration references remain fixed to the version they describe and are not
current-release metadata.

Before publishing either site, run:

```sh
/Users/jracine/Development/package_gallery_sync_audit.sh
```
