'use client'

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { useTranslations } from 'next-intl'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { type HomeSection } from '@/types/settings'

/**
 * Liga/desliga e reordena as seções da página inicial.
 *
 * Arrastar é o gesto natural para ordenar, mas NÃO substitui as setas: elas
 * continuam aqui como o caminho acessível (teclado, leitor de tela, toque
 * impreciso) e como plano B se o ponteiro falhar. O dnd-kit também move por
 * teclado — as setas ainda são o caminho mais direto e descobrível.
 */
export function HomeSectionsEditor({
  sections,
  onMove,
  onReorder,
  onToggle,
}: {
  sections: HomeSection[]
  onMove: (index: number, delta: -1 | 1) => void
  onReorder: (from: number, to: number) => void
  onToggle: (index: number) => void
}) {
  const tt = useTranslations('theme')
  const sensors = useSensors(
    /*
     * `distance: 6`: sem uma distância mínima, um clique no botão do olho
     * dentro do item viraria início de arrasto e a seção nunca alternava.
     */
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = sections.findIndex((s) => s.key === active.id)
    const to = sections.findIndex((s) => s.key === over.id)
    if (from !== -1 && to !== -1) onReorder(from, to)
  }

  return (
    <DndContext
      /*
       * `id` fixo por causa de SSR. Sem ele o dnd-kit numera os ids de
       * acessibilidade com um contador de instância, que não bate entre o
       * render do servidor e a hidratação: o `aria-describedby` saía
       * "DndDescribedBy-0" no HTML e "DndDescribedBy-1" no cliente. O React
       * avisa e NÃO corrige ("this won't be patched up") — o atributo fica
       * apontando para um elemento que não existe, e o leitor de tela perde a
       * instrução de como arrastar.
       */
      id="home-sections"
      sensors={sensors}
      collisionDetection={closestCenter}
      // A lista é vertical e fechada: sem os modificadores o item podia ser
      // arrastado para fora do card, o que sugere um destino que não existe.
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={sections.map((s) => s.key)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="divide-y divide-border rounded-lg border border-border">
          {sections.map((section, index) => (
            <SectionSortableItem
              key={section.key}
              section={section}
              index={index}
              total={sections.length}
              onMove={onMove}
              onToggle={onToggle}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

export function SectionSortableItem({
  section,
  index,
  total,
  onMove,
  onToggle,
}: {
  section: HomeSection
  index: number
  total: number
  onMove: (index: number, delta: -1 | 1) => void
  onToggle: (index: number) => void
}) {
  const tt = useTranslations('theme')
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.key })

  const label = tt(`homeSection.${section.key}`)

  return (
    <li
      ref={setNodeRef}
      style={{
        // O dnd-kit entrega a transição pronta em CSS: nada de biblioteca de
        // animação para o reordenar (o projeto não usa Framer Motion).
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'flex items-center gap-2 bg-background px-2 py-2 sm:px-3',
        isDragging && 'relative z-10 rounded-md shadow-lg ring-1 ring-vinho/40',
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Arrastar ${label} para reordenar`}
        className="shrink-0 cursor-grab touch-none rounded-md p-3 sm:p-2 text-texto-suave transition-colors hover:bg-creme hover:text-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>

      {/*
        Seção desligada some da home: 40% de opacidade e o olho riscado dizem
        isso sem depender só do texto tachado.
      */}
      <span
        className={cn(
          'min-w-0 flex-1 truncate transition-opacity',
          section.enabled
            ? 'font-medium text-foreground'
            : 'text-texto-suave line-through opacity-40',
        )}
      >
        {label}
      </span>

      <span className="flex shrink-0 items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onMove(index, -1)}
          disabled={index === 0}
          aria-label={`Mover ${label} para cima`}
        >
          <ArrowUp className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onMove(index, 1)}
          disabled={index === total - 1}
          aria-label={`Mover ${label} para baixo`}
        >
          <ArrowDown className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onToggle(index)}
          aria-label={section.enabled ? `Ocultar ${label}` : `Exibir ${label}`}
        >
          {section.enabled ? (
            <Eye className="size-4" />
          ) : (
            <EyeOff className="size-4 text-texto-suave" />
          )}
        </Button>
      </span>
    </li>
  )
}
