import {
  CARD_HOVERS, COLLECTIONS_LAYOUTS, CONTENT_DENSITIES, PRODUCT_IMAGE_RATIOS, PRODUCT_IMAGE_RATIO_CSS, STORIES_LAYOUTS, STICKY_HEADER_MODES,
  type StoreTheme,
} from '@/types/settings'
import { Bar, PickerGroup, PickerOption, type PickerPalette } from './layout-picker-primitives'
import { useTranslations } from 'next-intl'

function DensityPreview({ density, palette }: {
  density: StoreTheme['contentDensity']; palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const gap = density === 'compact' ? 3 : density === 'balanced' ? 7 : 11
  return <span className="flex aspect-[16/10] flex-col items-center justify-center p-2"
    style={{ background: palette.background, gap }}>
    {[60, 75, 50].map((width, index) => <span key={index} className="block rounded-[1px]"
      style={{ width: `${width}%`, height: 3, background: palette.primary, opacity: 0.4 }} />)}
  </span>
}

export function ContentDensityPicker({ value, palette, onChange }: {
  value: StoreTheme['contentDensity']; palette: PickerPalette
  onChange: (value: StoreTheme['contentDensity']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.contentDensity')}
    hint={ta('pickers.contentDensityHint')}
    className="grid-cols-3">
    {CONTENT_DENSITIES.map((density) => <PickerOption key={density} selected={value === density}
      onSelect={() => onChange(density)} label={tt(`contentDensity.${density}`)}
      hint={tt(`contentDensityHint.${density}`)} preview={<DensityPreview density={density} palette={palette} />} />)}
  </PickerGroup>
}

function ImageRatioPreview({ ratio, palette }: {
  ratio: StoreTheme['productImageRatio']; palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <span className="flex aspect-[16/10] items-center justify-center p-2.5" style={{ background: palette.background }}>
    <span className="flex h-full w-[58%] flex-col gap-1">
      <span className="w-full rounded-[2px]" style={{ aspectRatio: PRODUCT_IMAGE_RATIO_CSS[ratio],
        background: palette.primary, opacity: 0.32, maxHeight: '78%' }} />
      <Bar w="75%" color={palette.primary} h={2} /><Bar w="40%" color={palette.accent} h={2} />
    </span>
  </span>
}

export function ProductImageRatioPicker({ value, palette, onChange }: {
  value: StoreTheme['productImageRatio']; palette: PickerPalette
  onChange: (value: StoreTheme['productImageRatio']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.imageRatio')}
    hint={ta('pickers.imageRatioHint')} className="grid-cols-2 lg:grid-cols-4">
    {PRODUCT_IMAGE_RATIOS.map((ratio) => <PickerOption key={ratio} selected={value === ratio}
      onSelect={() => onChange(ratio)} label={tt(`productImageRatio.${ratio}`)}
      hint={tt(`productImageRatioHint.${ratio}`)} preview={<ImageRatioPreview ratio={ratio} palette={palette} />} />)}
  </PickerGroup>
}

function StoriesLayoutPreview({ layout, palette }: {
  layout: StoreTheme['storiesLayout']; palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const widths = layout === 'marquee' ? ['30%', '30%', '30%', '30%'] : ['34%', '34%', '34%']
  return <span className="flex aspect-[16/10] items-center gap-1.5 overflow-hidden p-2"
    style={{ background: palette.background, justifyContent: layout === 'marquee' ? 'center' : 'flex-start' }}>
    {widths.map((width, index) => <span key={index} className="h-[70%] flex-none rounded-[2px]"
      style={{ background: palette.primary, opacity: 0.3, width }} />)}
  </span>
}

export function StoriesLayoutPicker({ value, palette, onChange }: {
  value: StoreTheme['storiesLayout']; palette: PickerPalette
  onChange: (value: StoreTheme['storiesLayout']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.stories')} hint={ta('pickers.storiesHint')}
    className="grid-cols-2 sm:max-w-md">
    {STORIES_LAYOUTS.map((layout) => <PickerOption key={layout} selected={value === layout}
      onSelect={() => onChange(layout)} label={tt(`storiesLayout.${layout}`)}
      hint={tt(`storiesLayoutHint.${layout}`)} preview={<StoriesLayoutPreview layout={layout} palette={palette} />} />)}
  </PickerGroup>
}

function CollectionsLayoutPreview({ layout, palette }: {
  layout: StoreTheme['collectionsLayout']; palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const widths = layout === 'accordion' ? ['52%', '24%', '24%'] : ['33.33%', '33.33%', '33.33%']
  return <span className="flex aspect-[16/10] items-stretch gap-1 p-2" style={{ background: palette.background }}>
    {widths.map((width, index) => <span key={index} className="rounded-[2px]" style={{ width,
      background: palette.primary, opacity: layout === 'accordion' && index === 0 ? 0.42 : 0.28 }} />)}
  </span>
}

export function CollectionsLayoutPicker({ value, palette, onChange }: {
  value: StoreTheme['collectionsLayout']; palette: PickerPalette
  onChange: (value: StoreTheme['collectionsLayout']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.collections')}
    hint={ta('pickers.collectionsHint')} className="grid-cols-2 sm:max-w-md">
    {COLLECTIONS_LAYOUTS.map((layout) => <PickerOption key={layout} selected={value === layout}
      onSelect={() => onChange(layout)} label={tt(`collectionsLayout.${layout}`)}
      hint={tt(`collectionsLayoutHint.${layout}`)} preview={<CollectionsLayoutPreview layout={layout} palette={palette} />} />)}
  </PickerGroup>
}

function CardHoverPreview({ mode, palette }: { mode: StoreTheme['cardHover']; palette: PickerPalette }) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <span className="flex aspect-[16/10] items-center justify-center p-2.5" style={{ background: palette.background }}>
    <span className="relative flex h-full w-[52%] items-center justify-center">
      {mode === 'swap' && <span className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[2px]"
        style={{ background: palette.accent, opacity: 0.4 }} />}
      <span className="relative h-full w-full rounded-[2px]" style={{ background: palette.primary, opacity: 0.32 }}>
        {mode === 'zoom' && <span className="absolute inset-[22%] rounded-[1px] border"
          style={{ borderColor: palette.background, opacity: 0.9 }} />}
        {mode === 'overlay' && <span className="absolute inset-0 flex items-center justify-center rounded-[2px]"
          style={{ background: `color-mix(in srgb, ${palette.primary} 55%, transparent)` }}>
          <Bar w="45%" color={palette.background} h={3} />
        </span>}
      </span>
    </span>
  </span>
}

export function CardHoverPicker({ value, palette, onChange }: {
  value: StoreTheme['cardHover']; palette: PickerPalette
  onChange: (value: StoreTheme['cardHover']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.cardHover')}
    hint={ta('pickers.cardHoverHint')} className="grid-cols-2 lg:grid-cols-4">
    {CARD_HOVERS.map((mode) => <PickerOption key={mode} selected={value === mode}
      onSelect={() => onChange(mode)} label={tt(`cardHover.${mode}`)} hint={tt(`cardHoverHint.${mode}`)}
      preview={<CardHoverPreview mode={mode} palette={palette} />} />)}
  </PickerGroup>
}

function StickyHeaderPreview({ mode, palette }: {
  mode: StoreTheme['stickyHeader']; palette: PickerPalette
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const sticky = mode === 'on'
  return <span className="relative flex aspect-[16/10] flex-col overflow-hidden" style={{ background: palette.background }}>
    <span className="mt-5 flex flex-1 flex-col gap-1 px-2"><Bar w="70%" color={palette.primary} h={2} />
      <Bar w="50%" color={palette.accent} h={2} /><Bar w="60%" color={palette.primary} h={2} /></span>
    <span className="absolute inset-x-0 flex items-center gap-1 px-2 py-1" style={{ top: sticky ? 0 : -14,
      background: palette.primary, opacity: 0.95, boxShadow: sticky ? `0 3px 6px -3px ${palette.primary}` : 'none' }}>
      <Bar w="26%" color={palette.background} h={3} /><span className="ml-auto flex gap-1">
        <Bar w="8px" color={palette.background} h={2} /><Bar w="8px" color={palette.background} h={2} />
      </span>
    </span>
  </span>
}

export function StickyHeaderPicker({ value, palette, onChange }: {
  value: StoreTheme['stickyHeader']; palette: PickerPalette
  onChange: (value: StoreTheme['stickyHeader']) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return <PickerGroup label={ta('pickers.stickyHeader')}
    hint={ta('pickers.stickyHeaderHint')} className="grid-cols-2 sm:max-w-md">
    {STICKY_HEADER_MODES.map((mode) => <PickerOption key={mode} selected={value === mode}
      onSelect={() => onChange(mode)} label={tt(`stickyHeader.${mode}`)} hint={tt(`stickyHeaderHint.${mode}`)}
      preview={<StickyHeaderPreview mode={mode} palette={palette} />} />)}
  </PickerGroup>
}
