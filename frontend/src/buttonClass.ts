const looks = {
  primary: 'border-teal-800 bg-teal-800 text-white hover:bg-teal-900',
  secondary: 'border-neutral-400 bg-white hover:bg-neutral-100 disabled:border-neutral-200 disabled:text-neutral-400',
}

export type ButtonLook = keyof typeof looks

/** For buttons and for links that look like one. */
export const buttonClass = (look: ButtonLook = 'secondary') =>
  `inline-flex min-h-11 min-w-11 items-center justify-center rounded border px-3 ${looks[look]}`
