import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/*
 * Os tokens de tipografia do tema (`globals.css`) precisam ser declarados aqui:
 * sem isso o twMerge lê `text-micro` como COR e apaga a cor vizinha.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['micro', 'nano'],
      leading: ['prose'],
      tracking: ['caps-tight', 'caps', 'caps-wide', 'caps-xwide'],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
