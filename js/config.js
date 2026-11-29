/**
 * =====================================================================
 * JAMUSICA_CONFIG — בלוק ההגדרות המרכזי של האתר
 * לעדכון קבוע: ערכו כאן, או הדביקו את הבלוק שמועתק מפאנל הניהול
 * (לחיצה משולשת מהירה על הלוגו ← קוד PIN).
 * =====================================================================
 */
export const JAMUSICA_CONFIG = Object.freeze({
  adminPin: '2026',
  googleSheetsWebhookUrl: 'https://script.google.com/macros/s/AKfycbwN6Cj1VU5weN3JiqfM7idjkaE7wrBDFNgnyT-AcXNItx3shkPwnVSxWyzDfsTxlbQRnQ/exec',
  featuredEvent: {
    tag: '',
    title: 'ג׳אםהולדת לאיילה',
    celebrant: 'איילה',
    isoDate: '2026-12-06',
    time: '20:30',
    durationHours: 5,
    venue: 'אולפני ג׳וי, ראשון לציון (איזקסון 2)',
    price: 100,
    description: '',
    backSummary:
      'ערב חברים בלתי נשכח באולפני ג׳וי! ניגנו, שרנו, אלתרנו והרמנו לאיילה מכל הלב. תודה שהייתם חלק מזה.'
  },
  nextJam: {
    comingSoon: true,
    title: 'הג׳אם הבא',
    subtitle: 'לוקיישן ותאריך חדשים מתבשלים באולפן.',
    badge: 'בקרוב'
  },
  extraJams: [
    {
      title: 'ג׳אםהולדת לאורן',
      isoDate: '2026-11-19',
      venue: '',
      videos: 'https://www.youtube.com/playlist?list=PLGsh4ytr2GF0'
    }
  ],
  /*
   * סרט גלילה (אופציונלי) — וידאו שמתקדם פריים-אחר-פריים עם הגלילה.
   * src: נתיב ל-MP4 (למשל 'assets/film/guitar-explode.mp4')
   *   או framesPattern + frameCount לרצף תמונות ('assets/film/frames/####.webp').
   * כשהשדות ריקים — הסצנה פשוט לא מוצגת.
   */
  film: {
    src: '',
    framesPattern: '',
    frameCount: 0,
    eyebrow: 'מבפנים',
    title: 'כל כלי הוא עולם שלם.',
    subtitle: 'גללו — ותראו אותו מתפרק ומתחבר מחדש.'
  }
});
