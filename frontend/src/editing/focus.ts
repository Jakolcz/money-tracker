/**
 * Whether an answer from the server may move the focus. Only when it is in the part that goes away, or nowhere.
 * Otherwise the user is already typing somewhere else, and the rest of the text would end up in another field.
 */
export function mayMoveFocus(leaving?: Element | null) {
  const focused = document.activeElement
  return !focused || focused === document.body || !!leaving?.contains(focused)
}
