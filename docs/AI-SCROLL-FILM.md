# סרט גלילה (Scroll Film) — כלי שמתפרק ומתחבר בגלילה

האתר כבר כולל מנוע "סרט גלילה" (`js/motion/scroll-film.js`): וידאו שמתקדם **פריים־אחר־פריים לפי הגלילה**, מצויר על canvas עם החלקה (lerp) — אותה טכניקה של אתרי ההשקה של אפל ושל המדריכים ב־motionsites / komputermechanic.

הסצנה מופיעה אוטומטית אחרי כרטיס האירוע **רק כשמגדירים לה קובץ**.

## 1. מייצרים וידאו עם AI

כלים מומלצים: Higgsfield, Kling, Runway, Google Veo, Luma. העקרונות:

- **מצלמה סטטית**, רקע שחור או כהה אחיד, בלי טקסט בתוך הווידאו.
- תנועה אחת רציפה: **שלם → מתפרק לחלקים → מתחבר בחזרה** (או רק לפירוק — הגלילה אחורה "תחבר").
- 5–8 שניות, 1080p, 24fps.

### פרומפטים לדוגמה (באנגלית — עובדים טוב יותר במודלים)

**גיטרה חשמלית — exploded view**
> Cinematic product film of a red flame-maple electric guitar floating in a pitch-black studio, soft rim lighting. The guitar slowly disassembles in mid-air into an exploded view: strings unwind and float away, pickups, bridge, tuning pegs, knobs and the neck separate and hover in precise alignment, wood body splits into layers. Smooth, slow, symmetrical motion, static locked-off camera, ultra-detailed, photorealistic, 4K, no text.

**מערכת תופים**
> A full drum kit on a black void stage under a single warm spotlight. In slow motion the kit separates into its components: cymbals lift and spread outward, toms and snare drift apart, hardware stands unfold, drumsticks rotate in the air — a perfectly ordered exploded diagram. Static camera, photorealistic, dramatic rim light, no text.

**סקסופון**
> A vintage brass saxophone floating on pure black, studio product lighting with golden reflections. The saxophone gracefully disassembles: keys, pads, neck, mouthpiece and bell separate and hover in an exploded technical layout, then the parts glide back together. Static camera, macro detail, photorealistic, no text.

**פריים פתיחה (לקליפ image-to-video)** — אפשר להתחיל מאחת התמונות שכבר באתר (`assets/img/morph-guitar.jpg`, `morph-sax.jpg`) ולבקש מהמודל "animate this into an exploded view".

## 2. מחברים לאתר

### אפשרות א׳ — MP4 (הכי פשוט)
שמים את הקובץ ב־`assets/film/explode.mp4` ובפאנל הניהול (או ב־`js/config.js`):
```js
film: { src: 'assets/film/explode.mp4', framesPattern: '', frameCount: 0, ... }
```
הדפדפן מחלץ עד 90 פריימים מהווידאו בזמן הטעינה.

### אפשרות ב׳ — רצף תמונות (הכי חלק ומדויק, מומלץ)
מחלצים פריימים עם ffmpeg (WebP, רוחב 1600, 30 פריימים לשנייה):
```bash
mkdir -p assets/film/frames
ffmpeg -i explode.mp4 -vf "fps=30,scale=1600:-2" -c:v libwebp -quality 72 assets/film/frames/%04d.webp
```
ואז בהגדרות:
```js
film: { src: '', framesPattern: 'assets/film/frames/####.webp', frameCount: 180, ... }
```
(`frameCount` = מספר הקבצים שנוצרו; `####` מוחלף ב־0001, 0002 …)

**טיפים לביצועים:** 120–200 פריימים מספיקים; WebP באיכות 65–75 שוקל ~40–90KB לפריים. הגובה של הסצנה נקבע ב־`css/hero.css` (`.motion .film { height: 420svh; }`) — יותר גובה = גלילה איטית ומפורטת יותר.
