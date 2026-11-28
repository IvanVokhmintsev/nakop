export function validateMinutes(value: number | null | undefined): void {
  if (value != null && (!Number.isInteger(value) || value < 0 || value > 2_147_483_647)) {
    throw new Error('Укажите время целым числом минут')
  }
}
