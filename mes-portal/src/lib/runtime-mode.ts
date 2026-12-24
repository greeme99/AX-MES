// Keep server, middleware and browser on the same mode. Explicit false never
// silently turns a misconfigured real deployment into a demo.
export function isDemoMode() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === 'true' ||
    (process.env.NEXT_PUBLIC_DEMO_MODE === undefined && !process.env.NEXT_PUBLIC_API_URL)
}
