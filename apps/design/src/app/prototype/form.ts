import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { computed, type Ref } from 'vue'

import { validateAfterFirstError } from '@/app/settings/validation/use'

import { PROTOTYPE_PLATFORMS } from './types'

interface PrototypeFormMessages {
  briefRequired: string
  noAgents: string
}

/** The request form: the brief, the platform, and which agent. */
export function usePrototypeForm(messages: Readonly<Ref<PrototypeFormMessages>>) {
  const schema = computed(() =>
    v.object({
      brief: v.pipe(v.string(), v.trim(), v.nonEmpty(messages.value.briefRequired)),
      platform: v.picklist(PROTOTYPE_PLATFORMS),
      agentId: v.pipe(v.string(), v.nonEmpty(messages.value.noAgents))
    })
  )
  const form = useForm({
    initialValues: { brief: '', platform: 'mobile', agentId: '' },
    validationSchema: schema
  })
  const [brief] = form.defineField('brief', validateAfterFirstError)
  const [platform] = form.defineField('platform', validateAfterFirstError)
  const [agentId] = form.defineField('agentId', validateAfterFirstError)
  return { brief, platform, agentId, errors: form.errors, handleSubmit: form.handleSubmit }
}
