import { idEnTextoSchema } from '@studio/shared';
import { z } from 'zod';

export const idParamSchema = z.object({
  id: idEnTextoSchema,
});
