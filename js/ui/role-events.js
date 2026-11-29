/*
 * The stage and the RSVP form show the same choice ("what am I on?").
 * The form owns it; the stage asks for changes and is told the result.
 */

/** Stage → form: add or remove one role. `detail: { role: string }` */
export const TOGGLE_ROLE_EVENT = 'jam:toggle-role';

/** Form → everyone: the current selection. `detail: { roles: string[] }` */
export const ROLES_CHANGED_EVENT = 'jam:roles-changed';
