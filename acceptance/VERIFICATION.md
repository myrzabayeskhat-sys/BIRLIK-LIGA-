# Golos preview verification

Run on 7 Dec 2026 in headless Chrome on Linux, against `python3 preview.py --fixtures` at http://127.0.0.1:8193/. Viewports: 320, 390, and 1280. Data checks also ran with `node --test test/model.test.mjs` (8 passed).

Screenshots: `acceptance/screenshots/{home,schedule,match,standings,scorers,journal,transfers}-{320,390,1280}.jpg`.

## Passed

- League wordmark stays on one line at 320. Navigation is one scrolling row; `Турнирлік кесте` is fully inside the bar (not cut to `Турнир.`); scrolling reaches `Трансфер`. The page itself does not scroll sideways.
- Nav links and carousel dots are at least 44×44. No measured text is under 12px.
- Golos Text loads (weights 400 / 600 / 800 / 900, self-hosted). The font files contain Ә Ғ Қ Ң Ө Ұ Ү Һ І and the lowercase forms; the footer prints them.
- Upcoming cards use Swiper Cards, manual swipe, desktop and mobile arrows, and a `1 / 5` counter. Autoplay is off (index unchanged after 2.5s). `prefers-reduced-motion` hides the pitch and crest light and uses a plain slide; the next arrow still moves one card.
- Round 12 kickoffs: 21:00, 21:35, 22:10, 22:45, 23:20. DOSTAR · №7 Болат suspension is on the ULINGIR match.
- Finished and upcoming values are styled differently (lime kickoff time vs heavy score).
- SAUR 3:4 ESIL replay link is `youtu.be/40y4F_LIoTw`. Modeled stats stay 46/54, 13/17, 6/8, 4/5, 77/82 and are labeled `Модельдік көрсеткіштер` / `Нақты өлшеу емес`. Map action is 2GIS only.
- ZERDELI 5:3 ULINGIR timeline includes 16′ Автогол.
- Lineup is a 5-a-side board with substitutes and the sentence `Осы матчтың расталған бастапқы құрамы емес`.
- Standings: 9 teams, published order and points, TURAN and DOSTAR both on 25. Phone view shows №, Команда, О, ±, Ұпай. Full columns scroll with the team-name column `position: sticky`.
- Rank tabs Ұпай / Сұрмергендер / Ойыншылар do not overlap and are at least 44px tall.
- Scorers: top 15, search finds Ұлан, club cell is the badge only.
- Round 11 magazine line: `5 матч · 28 гол · 6 сары қағаз`.
- Жалын MUZTAU → JEBE shows `Трансфер құны: 23 720 000 USD` with no “virtual” wording. Player-seeking cards do not show a fee. Preview login/publish samples do not send a request.
- The preview server answers GET with `X-ABL-Data-Source` and returns 405 for POST.

## Not verified

- A physical iPhone (Safari) or Android phone (Chrome): finger swipe, edge-swipe / system back, and how Golos looks on those screens.
- Landscape orientation on a phone.
- A full click-through while the preview was proxying live (the screenshots above used `--fixtures`). A separate smoke check of `python3 preview.py --live` did return `GET /data.json` from astanabl.kz (`X-ABL-Data-Source: live`, completed round 11, 9 teams).
- Signed-in market contact details, captain review, and admin tools. The preview does not log in and does not post.
- A weak-network case where the font files fail to load (the CSS stack falls back to Segoe UI / system-ui, which was not forced offline here).
