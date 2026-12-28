import { useAuth, useSession } from '@clerk/react'
import { useEffect, useRef, useState } from 'react'

/** Elements mark themselves with `data-unsaved` while they hold something that is not on the server. */
export const hasUnsaved = () => document.querySelector('[data-unsaved]') !== null

const PREFIX = 'draft:'

function read<T>(key: string): T | undefined {
  const stored = sessionStorage.getItem(key)
  return stored === null ? undefined : JSON.parse(stored)
}

/**
 * Something typed and not saved yet, undefined when there is nothing. It is kept for this tab, because the page goes
 * away when the sign-in expires, and a phone may drop a tab in the background.
 */
export function useDraft<T>(name: string) {
  const { userId } = useAuth()
  const key = `${PREFIX}${userId}:${name}`
  const [draft, setDraft] = useState(() => read<T>(key))
  const latest = useRef(draft)

  /** `current` is up to date even when a save that started earlier ends. */
  function change(update: (current: T | undefined) => T | undefined) {
    const next = update(latest.current)
    latest.current = next
    if (next === undefined) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, JSON.stringify(next))
    setDraft(next)
  }

  return [draft, change] as const
}

export function dropDrafts() {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key)
}

const EXPIRES_AT = 'sign-in-expires-at'

/**
 * Drops the drafts when the user signs out, and keeps them only when the sign-in has run out of time. Clerk does not
 * say why a sign-in ended, so whatever is not an expiry by the clock counts as signing out.
 */
export function useDraftsEndWithSignOut() {
  const { isLoaded, session } = useSession()
  const expiresAt = session?.expireAt.getTime()

  useEffect(() => {
    if (!isLoaded) return
    if (expiresAt !== undefined) sessionStorage.setItem(EXPIRES_AT, String(expiresAt))
    // Stored, because the page may be loaded again between the expiry and this check.
    else if (Date.now() < Number(sessionStorage.getItem(EXPIRES_AT) ?? Infinity)) dropDrafts()
  }, [isLoaded, expiresAt])
}
