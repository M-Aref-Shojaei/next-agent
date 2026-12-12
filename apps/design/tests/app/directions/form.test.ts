import { describe, expect, test } from 'bun:test'
import { ref } from 'vue'

import { DIRECTION_COUNTS, useDirectionsForm } from '@/app/directions/form'
import { POSTURES, posturesFor } from '@/app/directions/prompts'

describe('directions form', () => {
  test('offers one to five directions and asks for two by default', () => {
    expect([...DIRECTION_COUNTS]).toEqual(['1', '2', '3', '4', '5'])
    const { count } = useDirectionsForm(ref({ briefRequired: 'brief', noAgents: 'agent' }))
    expect(count.value).toBe('2')
  })

  test('has a posture for every count it offers', () => {
    for (const count of DIRECTION_COUNTS) expect(posturesFor(Number(count))).toHaveLength(Number(count))
    expect(POSTURES.length).toBeGreaterThanOrEqual(5)
  })
})
