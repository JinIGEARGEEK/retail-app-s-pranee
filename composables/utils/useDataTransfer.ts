import { useI18n } from 'vue-i18n'

// Spreadsheet in and out for the items, customers and orders lists:
//   exportFile  the list as it is filtered on the page (all pages of it), as
//               Excel or CSV
//   downloadTemplate  the empty import file (headers as the app names them,
//               two fictional example rows)
// The xlsx library is loaded when a file is first made, not with the page.
export type ExportFormat = 'xlsx' | 'csv'

export const useDataTransfer = (kind: ImportKind) => {
  const { t, te } = useI18n()
  const { notifyApiError } = useApiErrorNotifier()
  const { notify } = useNotify()
  const branchStore = useBranchStore()
  const catalogStore = useCatalogStore()
  const itemsStore = useItemsStore()
  const customersStore = useCustomersStore()
  const ordersStore = useOrdersStore()
  const userStore = useUserStore()
  const working = ref(false)

  const fieldLabel = (key: string) => importFieldLabel(kind, key, branchStore.items, t, te)

  const columnLabel = (key: string) => {
    const own = `imports.${kind}.fields.${key}`
    return te(own) ? t(own) : t(`imports.export.columns.${key}`)
  }

  const labels = (): ExportLabels => ({
    column: columnLabel,
    active: t('imports.export.active'),
    inactive: t('imports.export.inactive'),
    yes: t('imports.export.yes'),
    no: t('imports.export.no'),
    tier: { general: t('global.priceTier.generalShort'), contractor: t('global.priceTier.contractorShort') },
    fulfillment: { pickup: t('global.fulfillment.pickup'), delivery: t('global.fulfillment.delivery') },
    orderStatus: orderStatusLabel,
    stockAt: b => t('imports.items.stockAt', { branch: b.name }),
  })

  const download = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    URL.revokeObjectURL(url)
  }

  // Excel opens a UTF-8 CSV as the local code page unless it starts with a
  // byte order mark, which turns Thai into gibberish.
  const writeFile = async (sheet: ExportCell[][], baseName: string, format: ExportFormat, sheetName: string) => {
    const XLSX = await import('xlsx')
    const worksheet = XLSX.utils.aoa_to_sheet(sheet)
    if (format === 'csv') {
      download(new Blob(['﻿', XLSX.utils.sheet_to_csv(worksheet)], { type: 'text/csv;charset=utf-8' }), `${baseName}.csv`)
      return
    }
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
    XLSX.writeFile(workbook, `${baseName}.xlsx`)
  }

  // Every page of the list for these filters, up to MAX_EXPORT_RECORDS.
  const fetchAllRecords = async <T>(fetchPage: (params: Record<string, unknown>) => Promise<{ items: T[], total: number, totalPage: number }>, params: Record<string, unknown>) => {
    const first = await fetchPage({ ...params, page: 1, per_page: EXPORT_PAGE_SIZE })
    const all = [...first.items]
    for (let page = 2; page <= first.totalPage && all.length < MAX_EXPORT_RECORDS; page++) {
      all.push(...(await fetchPage({ ...params, page, per_page: EXPORT_PAGE_SIZE })).items)
    }
    return { records: all.slice(0, MAX_EXPORT_RECORDS), total: first.total }
  }

  const loadReferences = async () => {
    await Promise.all([
      userStore.isAdmin ? branchStore.fetchAll() : branchStore.ensureLoaded(),
      kind === 'items' ? catalogStore.fetchCategories() : Promise.resolve(),
    ])
  }

  const fileDate = () => exportDate(new Date())

  const exportFile = async (format: ExportFormat, params: Record<string, unknown> = {}) => {
    if (working.value) return
    working.value = true
    try {
      await loadReferences()
      const L = labels()
      let sheet: ExportSheet
      let total: number
      let count: number
      if (kind === 'items') {
        const { records, total: all } = await fetchAllRecords(p => itemsStore.fetchList(p), params)
        // Staff see and count only their own branches' stock.
        const branches = branchStore.items.filter(b => userStore.canAccessBranch(b.id))
        sheet = buildItemsExport(records, { categories: catalogStore.categories, branches, labels: L })
        total = all
        count = records.length
      } else if (kind === 'customers') {
        const { records, total: all } = await fetchAllRecords(p => customersStore.fetchList(p), params)
        sheet = buildCustomersExport(records, L)
        total = all
        count = records.length
      } else {
        const { records, total: all } = await fetchAllRecords(p => ordersStore.fetchList(p), params)
        sheet = buildOrdersExport(records, L)
        total = all
        count = records.length
      }
      if (!count) {
        notify({ message: t('imports.export.empty'), type: 'warning' })
        return
      }
      await writeFile([sheet.headers, ...sheet.rows], t('imports.export.fileName', { kind, date: fileDate() }), format, t(`imports.export.sheet.${kind}`))
      if (total > count) notify({ message: t('imports.export.capped', { count: count.toLocaleString('en-US'), total: total.toLocaleString('en-US') }), type: 'warning' })
      else notify({ message: t('imports.export.done', { count: count.toLocaleString('en-US'), unit: t(`imports.${kind}.unit`) }), type: 'success' })
    } catch (err) {
      notifyApiError(err)
    } finally {
      working.value = false
    }
  }

  // Example rows are fictional.
  const templateRows = (): string[][] => {
    const branch = branchStore.items[0]
    const today = new Date()
    const yesterday = new Date(today.getTime() - 86_400_000)
    if (kind === 'items') {
      const category = catalogStore.categories[0]?.name ?? ''
      const stock = branchStore.items.map((_, i) => String(i === 0 ? 50 : 20))
      return [
        ['TEST-001', 'ตัวอย่าง ปูนกาวติดกระเบื้อง 20 กก.', category, 'ถุง', '185', '172', 'ตัวอย่างสินค้า', 'ใช้งาน', '20', '40', '30', '10', 'ไม่ใช่', ...stock],
        ['TEST-002', 'ตัวอย่าง ตะปูตอกไม้ 2 นิ้ว 1 กก.', category, 'กล่อง', '65', '', '', 'ซ่อน', '1', '', '', '', '', ...stock.map(() => '0')],
      ]
    }
    if (kind === 'customers') {
      return [
        ['somsak.example@example.com', 'สมศักดิ์', 'ตัวอย่าง', '0812345678', 'ทั่วไป', 'ใช้งาน'],
        ['builder.example@example.com', 'วิชัย', 'ทดสอบ', '0898765432', 'ผู้รับเหมา', 'ใช้งาน'],
      ]
    }
    const b = branch?.name ?? ''
    return [
      ['OLD-0001', exportDate(yesterday), 'customer@spranee.demo', '', b, 'CEM-50', '10', '145', 'เสร็จสิ้น', 'รับเองที่สาขา', '', '', '', '', ''],
      ['OLD-0001', '', '', '', '', 'SAND-C', '2', '450', '', '', '', '', '', '', ''],
      ['OLD-0002', exportDate(today), 'customer@spranee.demo', '', b, 'DB-12', '20', '', 'เสร็จสิ้น', 'จัดส่ง', '99 หมู่ 1 ต.ตัวอย่าง', '150', '', '', 'ตัวอย่างคำสั่งซื้อ'],
    ]
  }

  const importKeys = () => {
    if (kind === 'items') return itemImportFields(branchStore.items).map(f => f.key)
    if (kind === 'customers') return CUSTOMER_IMPORT_FIELDS.map(f => f.key).filter(k => k !== 'full_name')
    return ORDER_IMPORT_FIELDS.map(f => f.key)
  }

  const downloadTemplate = async () => {
    if (working.value) return
    working.value = true
    try {
      await loadReferences()
      await writeFile([importKeys().map(fieldLabel), ...templateRows()], t('imports.templateFileName', { kind }).replace(/\.xlsx$/, ''), 'xlsx', 'Import')
    } catch (err) {
      notifyApiError(err)
    } finally {
      working.value = false
    }
  }

  return { working, exportFile, downloadTemplate, fieldLabel, importKeys }
}

// Heading of an import field, as the app names it (also the template's).
export const importFieldLabel = (kind: ImportKind, key: string, branches: Pick<Branch, 'id' | 'name'>[], t: (key: string, values?: Record<string, unknown>) => string, te: (key: string) => boolean) => {
  if (kind === 'items' && key.startsWith(ITEM_STOCK_PREFIX)) {
    const branch = branches.find(b => `${ITEM_STOCK_PREFIX}${b.id}` === key)
    return t('imports.items.stockAt', { branch: branch?.name ?? key })
  }
  const path = `imports.${kind}.fields.${key}`
  return te(path) ? t(path) : key
}
