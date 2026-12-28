import { useBeforeUnload, useBlocker } from 'react-router'

/** Elements mark themselves with `data-unsaved` while they hold something that is not on the server. */
export const hasUnsaved = () => document.querySelector('[data-unsaved]') !== null

/** Asks before the page is left with something unsaved. */
export function useLeaveQuestion() {
  useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      hasUnsaved() &&
      !window.confirm('Některé změny ještě nejsou uložené. Opravdu odejít?'),
  )
  useBeforeUnload((event) => {
    if (hasUnsaved()) event.preventDefault()
  })
}
