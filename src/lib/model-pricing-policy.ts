import { z } from 'zod'

const price = z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/).nullable()

export const modelPricingSchema = z.object({
  inputPricePerMTok: price,
  outputPricePerMTok: price,
}).strict()
