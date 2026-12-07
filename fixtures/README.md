# Preview fixtures

These JSON files are captured **public GET** responses from https://astanabl.kz (December 2026).

They are only for local preview when the live site is not contacted (`python3 preview.py --fixtures`, or automatic fallback). Each file is marked with `_previewFixture: true`.

The site still requests the live paths (`/data.json`, `/engagement.json`, `/api/players/schedule`, `/api/players/transactions`, `/api/players/public`, `/api/players/market`). Nothing here is a new data model, and nothing is posted back to production.
