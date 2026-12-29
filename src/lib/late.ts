/** The register's «متأخر» rule, up to month `m` (0 = January): four unpaid months of the year so
 *  far, or none of the last four. `mask` is the subscriber_year paid mask. Nobody before April. */
export function lateSql(m: number, mask = 'COALESCE(y.paid_mask, 0)'): string {
  if (m < 3) return '0';
  const paid = Array.from({ length: m + 1 }, (_, b) => `((${mask} >> ${b}) & 1)`).join(' + ');
  return `((${m + 1} - (${paid})) >= 4 OR (${mask} & ${0b1111 << (m - 3)}) = 0)`;
}
