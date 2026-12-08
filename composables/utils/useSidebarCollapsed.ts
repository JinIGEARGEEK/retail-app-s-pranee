// Staff sidebar: open (labels) or collapsed to an icon strip. Open by
// default; a per-viewer preference, so it lives in localStorage (guarded:
// this runs in the app shell, a storage error must not break the mount).
const STORAGE_KEY = 'sidebar-collapsed'

export const useSidebarCollapsed = () => {
  const collapsed = useState('sidebar-collapsed', () => {
    if (!import.meta.client) return false
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const toggle = () => {
    collapsed.value = !collapsed.value
    try {
      localStorage.setItem(STORAGE_KEY, collapsed.value ? '1' : '0')
    } catch {
      // Not saved: the choice lasts until reload.
    }
  }

  return { collapsed, toggle }
}
