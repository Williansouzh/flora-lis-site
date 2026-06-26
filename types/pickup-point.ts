/** Ponto de retirada configurável no painel. */
export interface PickupPoint {
  id: string
  name: string
  street: string
  number: string
  complement?: string
  neighborhood: string
  city: string
  state: string
  zipCode: string
  hours?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** Campos aceitos ao criar/editar (sem metadados gerados). */
export type PickupPointInput = Omit<
  PickupPoint,
  'id' | 'createdAt' | 'updatedAt'
>
