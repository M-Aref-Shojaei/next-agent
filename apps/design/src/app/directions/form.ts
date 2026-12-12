import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { computed, type Ref } from 'vue'

import { validateAfterFirstError } from '@/app/settings/validation/use'

/** How many directions a request may ask for, as the count control offers them. */
export const DIRECTION_COUNTS = ['1', '2', '3', '4', '5'] as const

interface DirectionsFormMessages {
  briefRequired: string
  noAgents: string
}

/** The request form: the brief, how many directions, which agent, and whether to score them. */
export function useDirectionsForm(messages: Readonly<Ref<DirectionsFormMessages>>) {
  const schema = computed(() =>
    v.object({
      brief: v.pipe(v.string(), v.trim(), v.nonEmpty(messages.value.briefRequired)),
      count: v.picklist(DIRECTION_COUNTS),
      agentId: v.pipe(v.string(), v.nonEmpty(messages.value.noAgents)),
      critique: v.boolean()
    })
  )
  const form = useForm({
    initialValues: { brief: '', count: '2', agentId: '', critique: true },
    validationSchema: schema
  })
  const [brief] = form.defineField('brief', validateAfterFirstError)
  const [count] = form.defineField('count', validateAfterFirstError)
  const [agentId] = form.defineField('agentId', validateAfterFirstError)
  const [critique] = form.defineField('critique', validateAfterFirstError)
  return {
    brief,
    count,
    agentId,
    critique,
    errors: form.errors,
    handleSubmit: form.handleSubmit
  }
}
