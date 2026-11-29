# ג׳אםוזיקה — JAMUSICA

אתר לניהול ג׳אמים מוזיקליים של חברים, בעברית, בסגנון אתרי ההשקה של אפל: צילומים אמיתיים של כלי נגינה **מתפרקים לאריחים בתלת־ממד ומתחברים** לכלי הבא תוך כדי גלילה, סצנות מוצמדות (pinned), שכבות "exploded view", קרוסלה אופקית של כלים, אישור הגעה עם כרטיס VIP הולוגרפי, וסאונד חי (Web Audio).

סטטי לגמרי — בלי build, בלי שרת. מתאים ל־GitHub Pages.

## העלאה ל־GitHub Pages

```bash
git init && git add . && git commit -m "feat: jamusica site"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```
ב־GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root**. אחרי דקה האתר זמין ב־`https://<user>.github.io/<repo>/`.

## הרצה מקומית

מודולי ES לא נטענים מ־`file://`, צריך שרת קטן:
```bash
python -m http.server 5173     # או: npm run serve
```
ופותחים http://localhost:5173

## ניהול האירועים

- **פאנל ניהול:** שלוש לחיצות מהירות על הלוגו ← קוד (ברירת מחדל `2026`).
  - "שמירה לתצוגה" משנה רק את הדפדפן שלך (localStorage).
  - "העתקת הגדרות ל־GitHub" מעתיק קובץ `js/config.js` מלא — מדביקים אותו במקום הקובץ ב־GitHub וכולם רואים את השינוי.
- **הכל נמצא ב־`js/config.js`:** כותרת, תאריך (`isoDate`), שעה, מיקום, מחיר, חוגג/ת (ריק = בלי עוגת יום הולדת), הג׳אם הבא, ג׳אמים נוספים, סרט גלילה.
- **תצוגה של "אחרי האירוע":** הוסיפו `?past=1` לכתובת.

> ⚠️ קוד הניהול הוא נעילת נוחות בלבד — האתר סטטי וציבורי, כל אחד יכול לקרוא את הקוד. אל תשימו בו סודות.

## אישורי הגעה ל־Google Sheets (מומלץ)

1. צרו Google Sheet ← Extensions ← Apps Script ← הדביקו את `apps-script/Code.gs`.
2. Deploy ← New deployment ← Web app ← Execute as: **Me**, Who has access: **Anyone**.
3. הדביקו את כתובת ה־`/exec` בפאנל הניהול (או ב־`googleSheetsWebhookUrl`).

מעכשיו כל אישור נשמר כשורה בגיליון, ו"הלהקה של הערב" מציגה בזמן אמת מי מגיע ועל איזה כלי (שמות פרטיים בלבד — טלפונים והערות נשארים בגיליון). בלי גיליון, כל מכשיר רואה רק את האישור של עצמו.

## סרט גלילה מ־AI

רוצים וידאו AI של כלי שמתפרק לחלקים בגלילה (כמו במדריכים של motionsites / komputermechanic)? המנוע כבר בפנים — ראו [docs/AI-SCROLL-FILM.md](docs/AI-SCROLL-FILM.md) לפרומפטים ופקודת ffmpeg.

## מבנה

```
index.html            כל הסצנות
css/                  base · hero (סצנות מוצמדות) · sections · forms
js/config.js          ← ההגדרות שעורכים
js/core/              לוגיקה טהורה (תאריכים, ולידציה, הגדרות, ליינאפ) + בדיקות
js/motion/            אנימציות גלילה (GSAP ScrollTrigger + Lenis)
js/ui/                טפסים, כרטיס VIP, ניהול, ליינאפ
js/audio/             סינתיסייזר Web Audio (גיטרה Karplus-Strong, תופים, קלידים…)
apps-script/Code.gs   בקאנד Google Sheets
assets/img/           צילומים (Unsplash License — קרדיטים בתחתית האתר)
```

## בדיקות

```bash
npm test          # node --test, בלי תלויות
npm run coverage
```

## נגישות וביצועים

- `prefers-reduced-motion` מכבה את כל האנימציות ומציג את התוכן כרגיל.
- אם ה־CDN של GSAP לא נטען, האתר נשאר שמיש בלי אנימציות.
- אריחי ה־hero מחושבים פעם אחת ומונפשים רק ב־`transform` (GPU); הקונפטי רץ רק כשיש חלקיקים.
