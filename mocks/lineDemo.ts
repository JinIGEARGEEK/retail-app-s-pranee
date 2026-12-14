// Demo mode only: stand-ins for LINE accounts, since the demo has no LINE
// channel. The simulated consent page (pages/auth/line/demo.vue) lets you
// pick one and hands the mock API an authorization code `demo:<key>`, which
// POST /auth/line and /auth/line/link resolve to the profile below.
// FICTIONAL people; the ids are made up and are never LINE's.
export interface DemoLineProfile {
  key: string
  line_user_id: string
  display_name: string
  picture_url: string | null
  email: string | null
}

export const DEMO_LINE_PROFILES: DemoLineProfile[] = [
  { key: 'manee', line_user_id: 'U-demo-manee', display_name: 'Manee 🌼', picture_url: null, email: 'manee@example.com' },
  { key: 'chai', line_user_id: 'U-demo-chai', display_name: 'ช่างชัย รับเหมา', picture_url: null, email: null },
]

export const DEMO_LINE_CODE_PREFIX = 'demo:'

export const demoLineProfileForCode = (code: string): DemoLineProfile | undefined =>
  code.startsWith(DEMO_LINE_CODE_PREFIX)
    ? DEMO_LINE_PROFILES.find(p => p.key === code.slice(DEMO_LINE_CODE_PREFIX.length))
    : undefined
