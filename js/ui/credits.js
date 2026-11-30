import { el } from './dom.js';

/** Credits — photos: Unsplash License; instrument samples: CC BY 3.0 (attribution required) and CC0. */
const CREDITS = Object.freeze([
  ['גיטרה חשמלית', 'Guilherme Paiva', 'https://unsplash.com/photos/OzSAqN4MjNE'],
  ['מערכת תופים', 'Gary Sandoz', 'https://unsplash.com/photos/76tH13OhnLs'],
  ['סקסופון', 'Smithsonian', 'https://unsplash.com/photos/FdrktJtw4TE'],
  ['קהל', 'ActionVance', 'https://unsplash.com/photos/eXVd7gDPO9A'],
  ['במה מוארת', 'Yvette de Wit', 'https://unsplash.com/photos/NYrVisodQ2M'],
  ['עוגת יום הולדת', 'Duncan Kidd', 'https://unsplash.com/photos/qSPxjNn7Uy8'],
  ['מיקסר', 'James Kovin', 'https://unsplash.com/photos/F2h_WbKnX4o'],
  ['גיטרה ומגבר', 'Francesco La Corte', 'https://unsplash.com/photos/vEJKEDnB9wA'],
  ['קונסולת הקלטה', 'Caught In Joy', 'https://unsplash.com/photos/llIZXpsK8Hs'],
  ['בירות', 'Jouwen Wang', 'https://unsplash.com/photos/uur6tpuzpLw'],
  ['גיטרה', 'Sou Jest', 'https://unsplash.com/photos/zLBSuge9JZ4'],
  ['בס', 'Matt Roskovec', 'https://unsplash.com/photos/q8xhKRYZKWk'],
  ['תופים', 'Luna Scott', 'https://unsplash.com/photos/Q3NA4PiC3fc'],
  ['קלידים', 'Gerold Hinzen', 'https://unsplash.com/photos/AhRygnKYHv8'],
  ['שירה', 'Max Ovcharenko', 'https://unsplash.com/photos/8bSSUiqAYNk'],
  ['סקסופון', 'benjamin lehman', 'https://unsplash.com/photos/0h2F-Ib2Zdo'],
  ['קונפטי', 'Samuel Regan-Asante', 'https://unsplash.com/photos/3BcNKoySAq0'],
  ['להקה על במה', 'Vishnu R Nair', 'https://unsplash.com/photos/m1WZS5ye404'],
  ['סנר (מפורק)', 'Pearl Drums', 'https://unsplash.com/photos/TwKGvKSAEI0'],
  ['עור הסנר', 'Pearl Drums', 'https://unsplash.com/photos/7V_0OSQiO_E'],
  ['מיתרי הסנר', 'Pearl Drums', 'https://unsplash.com/photos/5rgvY2-1-KI'],
  ['גיטרת לס פול (מפורקת)', 'Maxime Favier', 'https://unsplash.com/photos/0s6QRBTNRbM'],
  ['דגימות גיטרה, בס, פסנתר וסקסופון (CC BY 3.0)', 'nbrosowsky / tonejs-instruments', 'https://github.com/nbrosowsky/tonejs-instruments'],
  ['דגימות תופים ומחיאות כפיים (CC0)', 'Versilian Community Sample Library', 'https://github.com/sgossner/VCSL']
]);

/** @param {HTMLElement | null} list */
export function renderCredits(list) {
  list?.replaceChildren(...CREDITS.map(([what, who, url]) => el('li', {}, [
    `${what} — `,
    el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: who })
  ])));
}
