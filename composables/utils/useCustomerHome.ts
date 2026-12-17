import { activePromotion, deliveryFeeRange, deliveryOffered } from '~/composables/utils/useDeliveryFee'
import { useI18n } from 'vue-i18n'
import { isoWeekday } from './useOpeningHours'
import { orderTrackerSteps, TERMINAL_ORDER_STATUSES } from './useOrderStatus'

// The customer home page's data, shared by its phone layout
// (`Home/Mobile.vue`) and its desktop layout (`Home/Desktop.vue`): the open
// branches, the customer's branch and cart, their orders still in progress,
// and the switch-branch flow (confirms before emptying a cart).

export type OrderProgressState = 'done' | 'current' | 'error' | 'todo'

// An order's happy-path steps as states, by the same rules as
// `Order/StatusTracker.vue`: a rejected payment marks step 1 in red.
export const orderProgress = (order: Order) => {
  const flow = orderTrackerSteps(order.fulfillment, order.status_history.some(e => e.status === 'awaiting_payment'), !!order.approval)
  const rejected = order.status === 'payment_rejected'
  const checkIndex = flow.indexOf('pending_review')
  const reached = rejected ? checkIndex : Math.max(0, ...order.status_history.map(e => flow.indexOf(e.status)))
  const steps = flow.map((_, i): OrderProgressState => {
    if (rejected && i === checkIndex) return 'error'
    if (i < reached) return 'done'
    return i === reached ? 'current' : 'todo'
  })
  return { reached, steps }
}

export const useCustomerHome = () => {
  const { t } = useI18n()
  const { currency } = useFormatter()
  const branchStore = useBranchStore()
  const cartStore = useCartStore()
  const ordersStore = useOrdersStore()
  const { choose, confirmOpen, confirmSwitch, cartCount } = useBranchSwitch(() => navigateTo('/shop'))

  const deliveryText = (branch: Branch) => {
    const d = branch.delivery
    if (!deliveryOffered(d)) return t('branches.delivery.none')
    const promo = activePromotion(d)
    const over = promo ? currency(promo.min_subtotal) : null
    // Priced by weight: the rate, then what the running promotion gives.
    if (d.rate_per_km != null) {
      const rate = t('branches.delivery.perKm', { rate: currency(d.rate_per_km) })
      if (!promo || !over) return rate
      const offer = promo.free_km != null
        ? t('branches.delivery.promoKm', { over, km: promo.free_km })
        : t('branches.delivery.promoAll', { over })
      return `${rate} · ${offer}`
    }
    const range = deliveryFeeRange(d)!
    if (range.max === 0) return t('branches.delivery.free')
    if (range.min === range.max) {
      return over
        ? t('branches.delivery.feeFreeOver', { fee: currency(range.min), over })
        : t('branches.delivery.fee', { fee: currency(range.min) })
    }
    const min = currency(range.min)
    const max = currency(range.max)
    return over ? t('branches.delivery.feeRangeFreeOver', { min, max, over }) : t('branches.delivery.feeRange', { min, max })
  }

  const todayOf = (branch: Branch) => branch.opening_hours?.find(d => d.day === isoWeekday(new Date()))

  const resumeBranch = computed(() => branchStore.selected)
  // The cart only counts for that branch when its items come from there.
  const cartHere = computed(() => !cartStore.isEmpty && cartStore.branchId === resumeBranch.value?.id)

  // Orders: the ones still in progress (newest first), and whether they've ever ordered.
  const activeOrders = ref<Order[]>([])
  const activeOrder = computed(() => activeOrders.value[0] ?? null)
  const activeCount = computed(() => activeOrders.value.length)
  const hasOrders = ref(false)
  const ordersChecked = ref(false)

  const loadOrders = async () => {
    try {
      const { items, total } = await ordersStore.fetchList({ per_page: 20, sort: '-created_at' })
      activeOrders.value = items.filter(o => !TERMINAL_ORDER_STATUSES.includes(o.status))
      hasOrders.value = total > 0
    } catch {
      // Optional extras; the branch list still works without them.
    } finally {
      ordersChecked.value = true
    }
  }

  const loading = ref(true)
  const loadFailed = ref(false)

  const load = async () => {
    loading.value = true
    loadFailed.value = false
    try {
      await branchStore.fetchAll()
    } catch {
      loadFailed.value = true
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    load()
    loadOrders()
  })

  return {
    choose,
    confirmOpen,
    confirmSwitch,
    cartCount,
    deliveryText,
    todayOf,
    resumeBranch,
    cartHere,
    activeOrders,
    activeOrder,
    activeCount,
    hasOrders,
    ordersChecked,
    loading,
    loadFailed,
    load,
  }
}
