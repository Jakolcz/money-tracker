import { useState } from 'react'
import { saveErrorText } from '../errorText.ts'

/** State of a form for `EditForm`. `saved` is what the fields show until they are changed. */
export function useEditForm<F extends object>(saved: F) {
  /** Only what was changed, so that the rest follows the saved data when it is loaded again. */
  const [draft, setDraft] = useState<Partial<F>>({})
  const [errors, setErrors] = useState<{ [field in keyof F | 'save']?: string }>({})
  const [saving, setSaving] = useState(false)

  function change(values: Partial<F>) {
    if (saving) return
    const next = { ...draft, ...values }
    // Typed and taken back is not a change.
    for (const field in next) if (next[field] === saved[field]) delete next[field]
    setDraft(next)
  }

  /** On success the parent takes the form away, so only a failure is left to handle. */
  async function run(action: () => Promise<void>) {
    setSaving(true)
    setErrors({})
    try {
      await action()
    } catch (failure) {
      setErrors({ save: saveErrorText(failure) } as typeof errors)
      setSaving(false)
    }
  }

  /** Sends the form, or shows the problems and goes to the first one. `problems` are in the order of the fields. */
  function submit(form: HTMLFormElement, problems: { [field in keyof F]?: string }, action: () => Promise<void>) {
    if (saving) return
    const first = Object.entries(problems).find(([, problem]) => problem)
    if (!first) return void run(action)
    setErrors(problems as typeof errors)
    form.querySelector<HTMLElement>(`[name=${first[0]}]`)?.focus()
  }

  return { fields: { ...saved, ...draft }, unsaved: Object.keys(draft).length > 0, errors, saving, change, run, submit }
}
