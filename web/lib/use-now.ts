"use client"

import { useState, useEffect } from "react"

/**
 * Returns the current unix timestamp in seconds, updated every second.
 * Returns 0 on the server (SSR) so both sides agree and hydration never mismatches.
 * Components should treat `now === 0` as "not yet hydrated".
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(0) // 0 on server, real value on client

  useEffect(() => {
    setNow(Math.floor(Date.now() / 1000))
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}
