export function createId(prefix: string): string {
  const raw = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}-${raw}`;
}

export async function generateComplaintId(db: D1Database): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `CP-${year}-`;
  const row = await db
    .prepare(`SELECT id FROM complaints WHERE id LIKE ? ORDER BY id DESC LIMIT 1`)
    .bind(`${prefix}%`)
    .first<{ id: string }>();

  let nextNum = 1;
  if (row?.id) {
    const suffix = row.id.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextNum = parsed + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}
