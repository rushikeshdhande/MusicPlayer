export const uniqueById = <T extends { id: string | number }>(items: T[]): T[] =>
  [...new Map(items.map((item) => [String(item.id), item])).values()];