export const INTEGRATION_EVENT_TYPES = [
  'order.created',
  'order.status_changed',
  'catalog.variant.created',
  'catalog.variant.updated',
  'catalog.variant.disabled',
  'catalog.variant.inventory-linked',
  'inventory.item.created',
  'inventory.item.updated',
  'inventory.item.disabled',
] as const;

export type IntegrationEventType = (typeof INTEGRATION_EVENT_TYPES)[number];
