/** Modo de exibição da lista de pedidos, lembrado entre visitas. */
export type ViewMode = 'card' | 'lista'

const VIEW_KEY = 'flora:orders-view'

/*
 * Preferência do lojista persistida em localStorage, exposta como external
 * store: servidor e hidratação enxergam 'card' e o valor salvo entra na
 * primeira sincronização do cliente — sem setState dentro de efeito.
 */
let viewListeners: Array<() => void> = []

export const subscribeView = (listener: () => void) => {
  viewListeners.push(listener)
  return () => {
    viewListeners = viewListeners.filter((l) => l !== listener)
  }
}

export const readView = (): ViewMode =>
  localStorage.getItem(VIEW_KEY) === 'lista' ? 'lista' : 'card'

export const changeView = (mode: ViewMode) => {
  localStorage.setItem(VIEW_KEY, mode)
  for (const listener of viewListeners) listener()
}
