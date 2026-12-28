import type { ComponentProps } from 'react'
import { buttonClass, type ButtonLook } from './buttonClass.ts'

export function Button({ look, ...props }: ComponentProps<'button'> & { look?: ButtonLook }) {
  return <button type="button" className={buttonClass(look)} {...props} />
}
