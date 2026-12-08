<template>
  <!-- Not dismissible mid-import: the request keeps running and its result
  would have nowhere to show. -->
  <UModal
    :open="open"
    :title="t(`imports.${kind}.title`)"
    :description="t(`imports.${kind}.description`)"
    :dismissible="!importing"
    :close="!importing"
    :ui="{ content: 'sm:max-w-4xl max-h-[85vh]' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <div class="flex flex-col gap-4" :data-cy="`import-${kind}-body`">
        <template v-if="step === 'upload'">
          <!-- sr-only, not hidden: the input stays focusable for keyboards. -->
          <label
            class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:bg-(--color-light-gray-1) has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--color-primary)"
            :class="dragging ? 'border-(--color-primary) bg-(--color-light-gray-1)' : 'border-(--color-light-gray-2)'"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="onDrop"
          >
            <UIcon name="material-symbols:upload-file-outline" class="size-8 text-(--color-primary)" aria-hidden="true" />
            <span class="text-sm font-medium">{{ t('imports.chooseFile') }}</span>
            <span class="text-xs text-(--color-gray)">{{ t('imports.acceptedFormats', { max: maxRowsLabel }) }}</span>
            <input type="file" :accept="ACCEPT" class="sr-only" data-cy="import-file" @change="onFileChange">
          </label>
          <p v-if="reading" class="text-sm text-(--color-gray)">{{ t('imports.reading') }}</p>
          <UAlert v-if="fileError" color="error" variant="subtle" :title="fileError" data-cy="import-file-error" />

          <section class="flex flex-col gap-2 rounded-xl bg-(--color-light-gray-1) p-4 text-sm">
            <p class="font-medium">{{ t('imports.howTitle') }}</p>
            <ul class="list-disc space-y-1 pl-5 text-(--color-dark-gray)">
              <li v-for="(line, i) in howLines" :key="i">{{ line }}</li>
            </ul>
            <UButton
              class="mt-1 self-start rounded-lg"
              color="primary"
              variant="outline"
              size="sm"
              icon="material-symbols:download"
              :label="t('imports.downloadTemplate')"
              data-cy="import-template"
              @click="downloadTemplate"
            />
          </section>
        </template>

        <template v-else-if="step === 'map'">
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{{ t('imports.fileSummary', { file: fileName, rows: sheetRows.length }) }}</span>
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              class="rounded-lg"
              icon="material-symbols:swap-horiz"
              :label="t('imports.chooseAnother')"
              :disabled="importing"
              data-cy="import-choose-another"
              @click="reset"
            />
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('imports.mapHeading') }}</h3>
            <p class="text-xs text-(--color-gray)">{{ t('imports.mapHint') }}</p>
            <UAlert v-if="mappingErrors.length" color="error" variant="subtle" :title="mappingErrors.join(' ')" data-cy="import-mapping-error" />
            <ul class="divide-y divide-(--color-light-gray-2) rounded-xl ring-1 ring-(--color-light-gray-2)">
              <li
                v-for="(header, index) in headers"
                :key="index"
                class="grid grid-cols-1 items-center gap-2 px-3 py-2 sm:grid-cols-2"
                :data-cy="`import-column-${index}`"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ header }}</p>
                  <p class="truncate text-xs text-(--color-gray)">{{ columnSample(index) }}</p>
                </div>
                <InputSelect
                  v-model="mapping[index]"
                  :name="`import-column-${index}`"
                  :aria-label="header"
                  :options="targetOptions"
                  :disable="importing"
                  size="sm"
                  :data-cy="`import-target-${index}`"
                />
              </li>
            </ul>
          </section>

          <section v-if="previewFields.length" class="flex flex-col gap-2">
            <h3 class="text-sm font-medium">{{ t('imports.previewHeading', { count: previewRows.length }) }}</h3>
            <div class="overflow-x-auto rounded-xl ring-1 ring-(--color-light-gray-2)">
              <table class="w-full text-left text-xs" data-cy="import-preview">
                <thead class="bg-(--color-light-gray-1)">
                  <tr>
                    <th class="px-2 py-1.5 font-medium">{{ t('imports.rowColumn') }}</th>
                    <th v-for="field in previewFields" :key="field" class="px-2 py-1.5 font-medium whitespace-nowrap">{{ fieldLabel(field) }}</th>
                    <th class="px-2 py-1.5 font-medium">{{ t('imports.statusColumn') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in previewRows" :key="row.sheetRow" class="border-t border-(--color-light-gray-2)">
                    <td class="px-2 py-1.5 text-(--color-gray)">{{ row.sheetRow }}</td>
                    <td
                      v-for="field in previewFields"
                      :key="field"
                      class="max-w-48 truncate px-2 py-1.5"
                      :class="{ 'bg-(--color-error-bg) text-(--color-danger-text)': row.error?.field === field }"
                    >
                      {{ row.values[field] }}
                    </td>
                    <td class="px-2 py-1.5 whitespace-nowrap">
                      <span v-if="row.error" class="text-(--color-danger-text)">{{ errorText(row.error) }}</span>
                      <span v-else class="text-(--color-success-text)">{{ t('imports.rowOk') }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <template v-if="!hasImportMappingProblems(problems)">
            <UAlert
              :color="invalidRows.length ? 'warning' : 'success'"
              variant="subtle"
              :title="t(`imports.${kind}.ready`, { valid: plan.records.length, ok: plan.rows.length - invalidRows.length, total: plan.rows.length })"
              :data-cy="invalidRows.length ? 'import-invalid' : 'import-ready'"
            >
              <template v-if="invalidRows.length" #description>
                <p class="mt-1">{{ t('imports.invalidSummary', { count: invalidRows.length }) }}</p>
                <ul class="mt-1 list-disc pl-5">
                  <li v-for="row in invalidRows.slice(0, PROBLEMS_SHOWN)" :key="row.sheetRow">
                    {{ t('imports.rowError', { row: row.sheetRow, message: errorText(row.error!) }) }}
                  </li>
                </ul>
                <p v-if="invalidRows.length > PROBLEMS_SHOWN" class="mt-1">{{ t('imports.moreProblems', { count: invalidRows.length - PROBLEMS_SHOWN }) }}</p>
                <UButton
                  class="mt-2 rounded-lg"
                  size="sm"
                  variant="outline"
                  color="primary"
                  icon="material-symbols:download"
                  :label="t('imports.downloadProblems')"
                  data-cy="import-download-invalid"
                  @click="downloadProblems(clientErrors)"
                />
              </template>
            </UAlert>
          </template>
          <p class="text-xs text-(--color-gray)">{{ t(`imports.${kind}.note`) }}</p>
        </template>

        <template v-else-if="result">
          <h3 class="text-sm font-medium">{{ t('imports.resultHeading') }}</h3>
          <dl class="grid gap-3" :class="resultTiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'" data-cy="import-result">
            <div v-for="tile in resultTiles" :key="tile.key" class="rounded-lg p-3" :class="tile.tone" :data-cy="`import-result-${tile.key}`">
              <dt class="text-xs">{{ tile.label }}</dt>
              <dd class="text-xl font-medium tabular-nums">{{ tile.value.toLocaleString('en-US') }}</dd>
            </div>
          </dl>

          <section v-if="result.accounts?.length" class="flex flex-col gap-2 rounded-xl bg-(--color-warning-bg) p-4 text-sm" data-cy="import-accounts">
            <p class="font-medium">{{ t('imports.customers.accountsTitle', { count: result.accounts.length }) }}</p>
            <p class="text-(--color-dark-gray)">{{ t('imports.customers.accountsHint') }}</p>
            <UButton
              class="self-start rounded-lg"
              size="sm"
              color="primary"
              icon="material-symbols:download"
              :label="t('imports.customers.downloadAccounts')"
              data-cy="import-download-accounts"
              @click="downloadAccounts"
            />
          </section>

          <UAlert v-if="resultErrors.length" color="warning" variant="subtle" :title="t('imports.resultProblems')" data-cy="import-result-errors">
            <template #description>
              <ul class="mt-1 list-disc pl-5">
                <li v-for="(e, i) in resultErrors.slice(0, PROBLEMS_SHOWN)" :key="i">
                  {{ t('imports.rowError', { row: e.row, message: e.message }) }}
                </li>
              </ul>
              <p v-if="resultErrors.length > PROBLEMS_SHOWN" class="mt-1">{{ t('imports.moreProblems', { count: resultErrors.length - PROBLEMS_SHOWN }) }}</p>
              <UButton
                class="mt-2 rounded-lg"
                size="sm"
                variant="outline"
                color="primary"
                icon="material-symbols:download"
                :label="t('imports.downloadProblems')"
                data-cy="import-download-result"
                @click="downloadProblems(resultErrors)"
              />
            </template>
          </UAlert>
        </template>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full gap-3">
        <ButtonPrimary
          class="flex-1"
          :label="step === 'result' ? t('imports.close') : t('imports.cancel')"
          cancel
          :disabled="importing"
          @click="onUpdateOpen(false)"
        />
        <ButtonPrimary
          v-if="step !== 'result'"
          class="flex-1"
          :label="t(`imports.${kind}.importButton`, { count: plan.records.length })"
          :disabled="importing || step !== 'map' || hasImportMappingProblems(problems) || plan.records.length === 0"
          :loading="importing"
          :loading-auto="false"
          data-cy="import-confirm"
          @click="onImport"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import * as XLSX from 'xlsx'

// The CSV/Excel import for items, customers and orders (Admin): upload →
// match columns (suggested from the headers) with a preview and every row
// checked → result. Each kind's fields and checks: importItems.ts,
// importCustomers.ts, importOrders.ts. Render it Lazy (the xlsx chunk).
const props = defineProps<{
  open: boolean
  kind: ImportKind
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'imported': [result: ImportResult]
}>()

const { t, te } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()
const itemsStore = useItemsStore()
const customersStore = useCustomersStore()
const ordersStore = useOrdersStore()

const ACCEPT = '.csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const PREVIEW_ROWS = 5
const PROBLEMS_SHOWN = 10
const maxRowsLabel = MAX_IMPORT_ROWS.toLocaleString('en-US')

const step = ref<'upload' | 'map' | 'result'>('upload')
const fileName = ref('')
const fileError = ref('')
const reading = ref(false)
const dragging = ref(false)
const headers = ref<string[]>([])
const sheetRows = ref<ImportSheetRow[]>([])
const mapping = ref<string[]>([])
const result = ref<ImportResult | null>(null)
const importing = ref(false)
// Rows held back before sending, kept for the result's problem list.
const heldBack = ref<ImportRowError[]>([])

const reset = () => {
  step.value = 'upload'
  fileName.value = ''
  fileError.value = ''
  headers.value = []
  sheetRows.value = []
  mapping.value = []
  result.value = null
  heldBack.value = []
}

const onUpdateOpen = (value: boolean) => {
  if (importing.value) return
  if (!value) reset()
  emit('update:open', value)
}

// Branches (Admin gets every one, closed too) and categories to match cells against.
watch(() => props.open, (open) => {
  if (!open) return
  branchStore.fetchAll().catch(notifyApiError)
  if (props.kind === 'items') catalogStore.fetchCategories().catch(notifyApiError)
}, { immediate: true })

// ── The kind ──
const fields = computed<ImportFieldDef[]>(() => {
  if (props.kind === 'items') return itemImportFields(branchStore.items)
  if (props.kind === 'customers') return CUSTOMER_IMPORT_FIELDS
  return ORDER_IMPORT_FIELDS
})
const required = computed(() => ({ items: ITEM_IMPORT_REQUIRED, customers: CUSTOMER_IMPORT_REQUIRED, orders: ORDER_IMPORT_REQUIRED })[props.kind])

const fieldLabel = (key: string) => {
  if (props.kind === 'items' && key.startsWith(ITEM_STOCK_PREFIX)) {
    const branch = branchStore.items.find(b => `${ITEM_STOCK_PREFIX}${b.id}` === key)
    return t('imports.items.stockAt', { branch: branch?.name ?? key })
  }
  const path = `imports.${props.kind}.fields.${key}`
  return te(path) ? t(path) : key
}
const labels = computed(() => Object.fromEntries(fields.value.map(f => [f.key, fieldLabel(f.key)])))

const howLines = computed(() => {
  const lines: string[] = []
  for (let i = 0; te(`imports.${props.kind}.how.${i}`); i++) lines.push(t(`imports.${props.kind}.how.${i}`))
  return lines
})

const plan = computed<ImportPlan<unknown>>(() => {
  if (step.value !== 'map') return { rows: [], records: [] }
  if (props.kind === 'items') return buildItemImport(sheetRows.value, mapping.value, { categories: catalogStore.categories, branches: branchStore.items })
  if (props.kind === 'customers') return buildCustomerImport(sheetRows.value, mapping.value)
  return buildOrderImport(sheetRows.value, mapping.value, { branches: branchStore.items })
})

const send = (records: unknown[]) => {
  if (props.kind === 'items') return itemsStore.importRows(records as ItemImportRecord[])
  if (props.kind === 'customers') return customersStore.importRows(records as CustomerImportRecord[])
  return ordersStore.importOrders(records as OrderImportRecord[])
}

// ── Mapping ──
const targetOptions = computed<Select[]>(() => [
  { label: t('imports.skipOption'), value: SKIP_COLUMN },
  ...fields.value.map(f => ({ label: fieldLabel(f.key), value: f.key })),
])

const columnSample = (index: number) => {
  const values = [...new Set(sheetRows.value.map(r => r.cells[index]).filter(Boolean))].slice(0, 3)
  return values.length ? t('imports.sample', { values: values.join(', ') }) : t('imports.noSample')
}

const problems = computed(() => importMappingProblems(mapping.value, required.value))
const mappingErrors = computed(() => [
  ...problems.value.missing.map(set => t('imports.missingRequired', { fields: set.map(fieldLabel).join(t('imports.or')) })),
  ...problems.value.duplicated.map(f => t('imports.duplicated', { field: fieldLabel(f) })),
])

const errorText = (error: { field: string, code: string }) => {
  const key = `imports.errors.${error.code}`
  const message = te(key) ? t(key) : t('global.genericError')
  return fields.value.some(f => f.key === error.field) || te(`imports.${props.kind}.fields.${error.field}`)
    ? `${fieldLabel(error.field)}: ${message}`
    : message
}

const invalidRows = computed(() => plan.value.rows.filter(r => r.error))
const clientErrors = computed(() => invalidRows.value.map(r => ({ row: r.sheetRow, message: errorText(r.error!) })))
const previewRows = computed(() => plan.value.rows.slice(0, PREVIEW_ROWS))
const previewFields = computed(() => fields.value.map(f => f.key).filter(k => mapping.value.includes(k)))

// ── Reading the file ──
// CSV is read as text with no type guessing, so phone numbers keep their
// leading 0 and 01/02/2025 stays day-first; Thai CSVs saved by older Excel
// are Windows-874, not UTF-8.
const decodeCsv = (buffer: ArrayBuffer) => {
  const utf8 = new TextDecoder('utf-8').decode(buffer)
  return utf8.includes('�') ? new TextDecoder('windows-874').decode(buffer) : utf8
}

const readRows = async (file: File): Promise<unknown[][]> => {
  const buffer = await file.arrayBuffer()
  const workbook = /\.csv$/i.test(file.name) || file.type === 'text/csv'
    ? XLSX.read(decodeCsv(buffer), { type: 'string', raw: true })
    : XLSX.read(buffer, { type: 'array', cellDates: true })
  const name = workbook.SheetNames[0]
  const sheet = name ? workbook.Sheets[name] : undefined
  const rows = sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' }) : []
  return rows.map(row => row.map(importCellText))
}

const loadFile = async (file: File | undefined) => {
  if (!file) return
  fileError.value = ''
  if (!/\.(csv|xlsx?)$/i.test(file.name)) {
    fileError.value = t('imports.errorType')
    return
  }
  fileName.value = file.name
  reading.value = true
  try {
    const parsed = parseImportSheet(await readRows(file))
    if (!parsed.ok) {
      fileError.value = {
        noHeader: t('imports.errorNoHeader'),
        noRows: t('imports.errorNoRows'),
        tooManyRows: t('imports.errorTooManyRows', { max: maxRowsLabel }),
      }[parsed.reason]
      return
    }
    headers.value = parsed.headers
    sheetRows.value = parsed.rows
    mapping.value = suggestImportMapping(parsed.headers, fields.value, labels.value)
    step.value = 'map'
  } catch {
    fileError.value = t('imports.errorParseFailed')
  } finally {
    reading.value = false
  }
}

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // Lets the same file be picked again after "Choose another file".
  input.value = ''
  loadFile(file)
}

const onDrop = (event: DragEvent) => {
  dragging.value = false
  loadFile(event.dataTransfer?.files?.[0])
}

// ── Import ──
const onImport = async () => {
  if (importing.value || hasImportMappingProblems(problems.value) || plan.value.records.length === 0) return
  importing.value = true
  try {
    const held = invalidRows.value.map(r => ({ row: r.sheetRow, ...r.error! }))
    const response = await send(plan.value.records)
    heldBack.value = held
    result.value = response
    step.value = 'result'
    emit('imported', response)
  } catch (err) {
    // Nothing was saved: the mapping stays for another try.
    notifyApiError(err)
  } finally {
    importing.value = false
  }
}

const resultErrors = computed(() => {
  if (!result.value) return []
  return [...heldBack.value, ...result.value.errors]
    .sort((a, b) => a.row - b.row)
    .map(e => ({ row: e.row, message: errorText(e) }))
})

// How many records (orders, not lines) the client held back.
const heldRecords = computed(() => {
  if (props.kind !== 'orders') return heldBack.value.length
  const rows = new Set(heldBack.value.map(e => e.row))
  const keys = new Set(sheetRows.value.filter(r => rows.has(r.sheetRow)).map((r) => {
    const number = mappedValues(r.cells, mapping.value).number
    return number ? number.trim().toUpperCase() : `#${r.sheetRow}`
  }))
  return keys.size
})

const resultTiles = computed(() => {
  const r = result.value
  if (!r) return []
  const unit = t(`imports.${props.kind}.unit`)
  const tiles = [
    { key: 'created', label: t('imports.created', { unit }), value: r.created, tone: 'bg-(--color-success-bg) text-(--color-success-text)' },
    { key: 'updated', label: t('imports.updated', { unit }), value: r.updated, tone: 'bg-(--color-light-gray-1)' },
    // Skipped: the server's plus the ones held back before sending.
    { key: 'skipped', label: t('imports.skipped', { unit }), value: r.skipped + heldRecords.value, tone: r.skipped + heldRecords.value ? 'bg-(--color-warning-bg)' : 'bg-(--color-light-gray-1)' },
  ]
  return props.kind === 'orders' ? tiles.filter(x => x.key !== 'updated') : tiles
})

// ── Downloads ──
const writeSheet = (sheet: unknown[][], fileName: string, sheetName: string) => {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheet), sheetName)
  XLSX.writeFile(workbook, fileName)
}

const downloadProblems = (errors: { row: number, message: string }[]) => {
  writeSheet(errorRowsSheet(headers.value, sheetRows.value, errors, t('imports.problemColumn')), t('imports.problemsFileName', { kind: props.kind }), 'Problems')
}

const downloadAccounts = () => {
  const accounts = result.value?.accounts ?? []
  writeSheet([
    [t('imports.customers.fields.full_name'), t('imports.customers.fields.email'), t('imports.customers.temporaryPassword')],
    ...accounts.map(a => [a.name, a.email, a.temporary_password]),
  ], 'new-customer-accounts.xlsx', 'Accounts')
}

// A ready-to-fill file: this kind's headers (as the app names them, so they
// match on upload) and example rows. All example data is fictional.
const templateRows = (): string[][] => {
  const branch = branchStore.items[0]
  const today = new Date()
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (props.kind === 'items') {
    const category = catalogStore.categories[0]?.name ?? ''
    const stock = branchStore.items.map((_, i) => String(i === 0 ? 50 : 20))
    return [
      ['TEST-001', 'ตัวอย่าง ปูนกาวติดกระเบื้อง 20 กก.', category, 'ถุง', '185', '172', 'ตัวอย่างสินค้า', 'ใช้งาน', ...stock],
      ['TEST-002', 'ตัวอย่าง ตะปูตอกไม้ 2 นิ้ว 1 กก.', category, 'กล่อง', '65', '', '', 'ซ่อน', ...stock.map(() => '0')],
    ]
  }
  if (props.kind === 'customers') {
    return [
      ['somsak.example@example.com', 'สมศักดิ์', 'ตัวอย่าง', '0812345678', 'ทั่วไป', 'ใช้งาน'],
      ['builder.example@example.com', 'วิชัย', 'ทดสอบ', '0898765432', 'ผู้รับเหมา', 'ใช้งาน'],
    ]
  }
  const b = branch?.name ?? ''
  return [
    ['OLD-0001', ymd(yesterday), 'customer@spranee.demo', '', b, 'CEM-50', '10', '145', 'เสร็จสิ้น', 'รับเองที่สาขา', '', '', '', '', ''],
    ['OLD-0001', '', '', '', '', 'SAND-C', '2', '450', '', '', '', '', '', '', ''],
    ['OLD-0002', ymd(today), 'customer@spranee.demo', '', b, 'DB-12', '20', '', 'เสร็จสิ้น', 'จัดส่ง', '99 หมู่ 1 ต.ตัวอย่าง', '150', '', '', 'ตัวอย่างคำสั่งซื้อ'],
  ]
}

const downloadTemplate = () => {
  const keys = fields.value.map(f => f.key).filter(k => !(props.kind === 'customers' && k === 'full_name'))
  writeSheet([keys.map(fieldLabel), ...templateRows()], t('imports.templateFileName', { kind: props.kind }), 'Import')
}
</script>
