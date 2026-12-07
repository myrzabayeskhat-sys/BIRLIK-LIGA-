# BIRLIK LIGA · Golos preview

Local visual rebuild of the public [astanabl.kz](https://astanabl.kz) front end (Kazakh, Astana 35+ futsal). This is a review preview. It is not deployed, and it does not write to the MegaHost server.

## Preview

```bash
python3 preview.py
```

Then open http://127.0.0.1:8193/

The page requests the same public paths as the live site: `/data.json`, `/engagement.json`, `/api/players/schedule`, `/api/players/transactions`, `/api/players/public`, `/api/players/market`, and `/api/players/avatar/<id>`.

- Default: those GETs are proxied read-only to https://astanabl.kz. If the live host does not answer, the server falls back to `fixtures/` (captured public responses, each marked `_previewFixture`).
- `python3 preview.py --fixtures` serves only those captured responses.
- `python3 preview.py --live` proxies and does not fall back.

POST, PUT, PATCH, and DELETE are rejected. Login and publish controls in the preview are samples; they do not call production.

## Checks

```bash
node --test test/model.test.mjs
```

Screenshots and the pass/fail list are in `acceptance/`.

## What is vendored

- Golos Text (SIL Open Font License), self-hosted in `site/assets/golos/`, weights 400, 600, 800, and 900. No font CDN.
- Swiper 12.0.3 (MIT), in `site/vendor/swiper/`. The card stack does not autoplay.
