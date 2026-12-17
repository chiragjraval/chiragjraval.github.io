# Long-Term Breakout Screener index config

`indices.json` controls which market indices are fetched and displayed in the
Indices tab. It is intentionally plain JSON so it can be edited without code
changes.

## Format

```json
{
  "momentumBenchmarkId": "nifty-500",
  "indices": [
    {
      "id": "nifty-50",
      "name": "NIFTY 50",
      "screenerCompanyId": "1272594",
      "companyPageSlug": "NIFTY"
    }
  ]
}
```

Fields:

- `momentumBenchmarkId`: the `id` of the index used as the relative-momentum
  benchmark. It **must** match one entry in `indices`; the pipeline fails fast
  otherwise. Keep `nifty-500` unless you intentionally change the benchmark.
- `indices`: ordered list of indices to fetch. Each entry requires:
  - `id`: URL/file-safe identifier used in `summary.json`, `breakouts.json`
    references, and `details/indices/<id>.json`. Use lowercase letters,
    digits, and hyphens. Must be unique.
  - `name`: display name shown in the UI.
  - `screenerCompanyId`: numeric Screener company id used by the chart API:
    `https://www.screener.in/api/company/<screenerCompanyId>/chart/`.
  - `companyPageSlug`: Screener index page slug used as the Referer header:
    `https://www.screener.in/company/<companyPageSlug>/`.

## Editing

- **Add an index**: copy an existing entry, change all four fields, and append
  it to `indices`.
- **Remove an index**: delete its entry. Do not remove the entry referenced by
  `momentumBenchmarkId`.
- **Reorder**: array order is preserved in generated summary metadata.
- Screener's public index page URL looks like
  `https://www.screener.in/company/<companyPageSlug>/`, and its chart requests
  contain the numeric `<screenerCompanyId>`.
- Invalid JSON, missing fields, duplicate `id` values, an empty `indices`
  list, or a missing benchmark entry are rejected before any network request.
- Changes take effect on the next pipeline run (or workflow dispatch).
