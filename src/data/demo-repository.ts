/**
 * Zone A TODO: explicit single-user demo adapter implementing AdssRepository.
 * Label all synthetic data as demo. Not a multi-user product.
 */
import type { AdssRepository } from './repositories'

export function createDemoRepository(): AdssRepository {
  throw new Error('Zone A: implement createDemoRepository')
}
