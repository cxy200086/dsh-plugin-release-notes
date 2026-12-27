# Changelog

## 1.0.0 — 2026-12-27

### Added

- Hovering the **新版本 / New version** button in DeepSeek Harness shows the latest DeepSeek Harness release notes in a draggable popover.
- Host route `POST /api/dsh-release-notes` returns the latest DeepSeek Harness GitHub Release notes.
- Host route `POST /api/plugin-release-notes` resolves release notes for a newer published version of an installed plugin (package `CHANGELOG.md` from npm CDNs, or the matching GitHub Release body).
- English and Simplified Chinese UI text.

### Notes

- Requires DeepSeek Harness 0.4.0-rc.1 or newer.
- Only public data is fetched; results are cached in memory for five minutes; nothing is written to disk.
