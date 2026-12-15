export default defineAppConfig({
  ui: {
    colors: {
      primary: 'primary',
      secondary: 'secondary',
      // Registered in nuxt.config.ts ui.theme.colors (extra badge hue).
      purple: 'violet',
    },
    /*
     * Nuxt UI's own built-in icons (modal/toast close, select chevrons,
     * calendar arrows, loading spinners, ...) default to Lucide. Override
     * every key of Nuxt UI 3's `ui.icons` with the Material Symbols
     * equivalent so the whole app renders one icon set (CLAUDE.md rule) and
     * nothing needs the Lucide collection at all. If a Nuxt UI upgrade adds a
     * new key, add it here too (see node_modules/@nuxt/ui's default `icons`).
     */
    icons: {
      arrowLeft: 'material-symbols:arrow-back',
      arrowRight: 'material-symbols:arrow-forward',
      check: 'material-symbols:check',
      chevronDoubleLeft: 'material-symbols:keyboard-double-arrow-left',
      chevronDoubleRight: 'material-symbols:keyboard-double-arrow-right',
      chevronDown: 'material-symbols:keyboard-arrow-down',
      chevronLeft: 'material-symbols:keyboard-arrow-left',
      chevronRight: 'material-symbols:keyboard-arrow-right',
      chevronUp: 'material-symbols:keyboard-arrow-up',
      close: 'material-symbols:close',
      ellipsis: 'material-symbols:more-horiz',
      external: 'material-symbols:arrow-outward',
      file: 'material-symbols:draft-outline',
      folder: 'material-symbols:folder-outline',
      folderOpen: 'material-symbols:folder-open-outline',
      loading: 'material-symbols:progress-activity',
      minus: 'material-symbols:remove',
      plus: 'material-symbols:add',
      search: 'material-symbols:search',
      upload: 'material-symbols:upload',
    },
    tabs: {
      slots: {
        // `shadow-xl` here used to spread a large soft shadow well past the
        // pill's own bounds — on a thin tab strip (unlike a full UCard,
        // which has real body height to anchor a shadow that size against)
        // it read as a stray hazy gray box sitting under the tabs rather
        // than a shadow. `shadow-sm` keeps the glass-pill look grounded
        // without that artifact — see design-system.md §2.5 if you touch
        // this again.
        list: 'bg-white/65 backdrop-blur-2xl border border-white/90 divide-x divide-white/70 shadow-sm',
        // Nuxt UI's default only transitions the indicator's translate/width
        // (not its color) and gives the trigger's text-color a separate,
        // untimed `transition-colors` — the slide and the color/text change
        // finish at visibly different times. Widen the indicator's
        // transition to include background-color and match both durations
        // so the pill's movement and color settle together.
        indicator: 'transition-[translate,width,background-color] duration-300 ease-out',
        trigger: 'transition-colors duration-300 ease-out',
      },
    },
    card: {
      slots: {
        // Section cards read as "gray title band + white body" (mobile
        // ordering UI): the header gets a soft tint so stacked sections
        // separate at a glance.
        header: 'p-3 sm:p-4 bg-(--color-light-gray-1)',
        body: 'p-3 sm:p-4',
        footer: 'p-3 sm:p-4',
      },
      // Every outline (default) card gets the app's card border token instead
      // of Nuxt UI's fainter ring-default — set once here rather than as an
      // inline `ring-(--color-card-border)` on each UCard (design-system
      // §2.5.1). GLASS_PANEL_UI cards keep their own `ring-0` + blue border.
      variants: {
        variant: {
          outline: {
            root: 'bg-default rounded-xl ring ring-(--color-card-border) divide-y divide-default',
          },
        },
      },
    },
    modal: {
      slots: {
        overlay: 'fixed inset-0 bg-black/60',
        // Solid white, generously rounded, no dividers: a short question with
        // two pill buttons side by side (see ConfirmDeleteModal).
        content: 'bg-white rounded-xl divide-y-0 ring-0! shadow-2xl',
        header: 'px-5 pt-5 pb-0 min-h-0',
        body: 'px-5 py-5',
        footer: 'px-5 pt-0 pb-5',
        // Modals pass their heading via the `title` (and `description`)
        // props rather than a custom #header slot, so Reka renders a real
        // DialogTitle/DialogDescription and the dialog gets an accessible
        // name (aria-labelledby). These match the `<h3 class="text-lg
        // font-medium">` / gray subtitle the old custom headers used.
        title: 'text-lg font-medium',
        description: 'mt-1 text-sm text-(--color-gray)',
      },
    },
    // Nuxt UI's defaults set these titles and group labels in font-semibold;
    // the app tops out at font-medium (design-system §3.4).
    slideover: {
      slots: {
        title: 'font-medium',
      },
    },
    dropdownMenu: {
      slots: {
        label: 'font-medium',
      },
    },
    selectMenu: {
      slots: {
        label: 'font-medium',
      },
    },
    inputMenu: {
      slots: {
        label: 'font-medium',
      },
    },
    // The date picker marks today in font-semibold; the primary colour already
    // marks it, so it stays at the app's font-medium cap.
    calendar: {
      slots: {
        cellTrigger: 'data-today:font-medium',
      },
    },
    /*
     * Default unchecked box is just a faint `ring-accented` with no fill —
     * invisible against this app's translucent glass surfaces (modals,
     * tabs). Give it a solid white fill plus the app's card-border color so
     * it stays visible on any background, glass or opaque.
     */
    // Radius scale: 8px (rounded-lg) for controls — buttons, fields, tabs —
    // and 12px (rounded-xl) for surfaces — cards, modals, panels. Fully round
    // only for true circles (avatars, icon discs, count badges).
    /*
     * Buttons must stand out from the lavender page (--color-content-bg) and
     * the tinted card headers, which Nuxt UI's tinted `soft` and see-through
     * `outline` blend into. So both get a white fill: `outline` = full
     * colour ring (edit, receipt, export), `soft`/`subtle` = lighter colour
     * ring (contact and secondary actions). The colour says what the action
     * does: success = call / LINE, info = email / map, primary = edit and
     * documents, warning = reset, error = delete. Status colours are the
     * darker shades (global.css --ui-success etc.) so their text reads on
     * white. Labeled actions never use `ghost` (no fill, it vanishes).
     */
    // Badges: Nuxt UI's `sm` is 10px, too small for Thai glyphs (status, segment and
    // active badges all use it). Lift it to 12px (`text-xs` is 14px here, so the size
    // is explicit); the box grows with the text. Badges are chrome: 12px is their size.
    badge: {
      variants: {
        size: {
          sm: { base: 'text-[12px]/4 px-2 py-0.5 gap-1 rounded-sm' },
          md: { base: 'text-[12px]/4 px-2 py-1 gap-1 rounded-md' },
        },
      },
    },
    button: {
      compoundVariants: [
        { color: 'primary', variant: 'outline', class: 'bg-white ring-primary hover:bg-primary/10 active:bg-primary/15 disabled:bg-white' },
        { color: 'primary', variant: 'soft', class: 'bg-white ring ring-inset ring-primary/40 hover:bg-primary/10 hover:ring-primary/70 active:bg-primary/15 disabled:bg-white' },
        { color: 'primary', variant: 'subtle', class: 'bg-white ring ring-inset ring-primary/40 hover:bg-primary/10 hover:ring-primary/70 active:bg-primary/15 disabled:bg-white' },
        { color: 'success', variant: 'outline', class: 'bg-white ring-success hover:bg-success/10 active:bg-success/15 disabled:bg-white' },
        { color: 'success', variant: 'soft', class: 'bg-white ring ring-inset ring-success/40 hover:bg-success/10 hover:ring-success/70 active:bg-success/15 disabled:bg-white' },
        { color: 'success', variant: 'subtle', class: 'bg-white ring ring-inset ring-success/40 hover:bg-success/10 hover:ring-success/70 active:bg-success/15 disabled:bg-white' },
        { color: 'info', variant: 'outline', class: 'bg-white ring-info hover:bg-info/10 active:bg-info/15 disabled:bg-white' },
        { color: 'info', variant: 'soft', class: 'bg-white ring ring-inset ring-info/40 hover:bg-info/10 hover:ring-info/70 active:bg-info/15 disabled:bg-white' },
        { color: 'info', variant: 'subtle', class: 'bg-white ring ring-inset ring-info/40 hover:bg-info/10 hover:ring-info/70 active:bg-info/15 disabled:bg-white' },
        { color: 'warning', variant: 'outline', class: 'bg-white ring-warning hover:bg-warning/10 active:bg-warning/15 disabled:bg-white' },
        { color: 'warning', variant: 'soft', class: 'bg-white ring ring-inset ring-warning/40 hover:bg-warning/10 hover:ring-warning/70 active:bg-warning/15 disabled:bg-white' },
        { color: 'warning', variant: 'subtle', class: 'bg-white ring ring-inset ring-warning/40 hover:bg-warning/10 hover:ring-warning/70 active:bg-warning/15 disabled:bg-white' },
        { color: 'error', variant: 'outline', class: 'bg-white ring-error hover:bg-error/10 active:bg-error/15 disabled:bg-white' },
        { color: 'error', variant: 'soft', class: 'bg-white ring ring-inset ring-error/40 hover:bg-error/10 hover:ring-error/70 active:bg-error/15 disabled:bg-white' },
        { color: 'error', variant: 'subtle', class: 'bg-white ring ring-inset ring-error/40 hover:bg-error/10 hover:ring-error/70 active:bg-error/15 disabled:bg-white' },
      ],
    },
    input: {
      slots: {
        base: 'rounded-lg px-3.5',
      },
    },
    select: {
      slots: {
        base: 'rounded-lg px-3.5',
        label: 'font-medium',
      },
    },
    textarea: {
      slots: {
        base: 'rounded-lg px-3.5',
      },
    },
    checkbox: {
      slots: {
        base: 'bg-white ring-(--color-gray)',
      },
    },
  },
})
