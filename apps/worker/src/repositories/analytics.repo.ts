import type {
  AnalyticsOverview,
  CategoryStat,
  DepartmentStat,
  LocalityHotspot,
  PriorityStat,
  PublicStats,
  SeverityLevel,
  TrendPoint,
} from '@civicpulse/shared';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export async function getPublicStats(db: D1Database): Promise<PublicStats> {
  const row = await db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved,
         SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END) AS demo_count,
         AVG(CASE WHEN resolved_at IS NOT NULL
             THEN (julianday(resolved_at) - julianday(created_at)) * 24.0
             ELSE NULL END) AS avg_hours
       FROM complaints`,
    )
    .first<{ total: number; resolved: number; demo_count: number; avg_hours: number | null }>();

  const deptRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM departments WHERE is_active = 1`)
    .first<{ cnt: number }>();

  return {
    totalComplaints: Number(row?.total ?? 0),
    resolvedComplaints: Number(row?.resolved ?? 0),
    activeDepartments: Number(deptRow?.cnt ?? 0),
    avgResolutionHours: row?.avg_hours ? round1(Number(row.avg_hours)) : 0,
    isDemoSeeded: Number(row?.demo_count ?? 0) > 0,
  };
}

export async function getOverviewStats(
  db: D1Database,
  departmentId?: string,
): Promise<AnalyticsOverview> {
  const where = departmentId ? 'WHERE department_id = ?' : '';
  const bindArgs = departmentId ? [departmentId] : [];

  const row = await db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS open_cnt,
         SUM(CASE WHEN severity_level IN ('Critical', 'High') AND status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS high_prio,
         SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
         SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved,
         SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
         AVG(CASE WHEN resolved_at IS NOT NULL
             THEN (julianday(resolved_at) - julianday(created_at)) * 24.0
             ELSE NULL END) AS avg_hours
       FROM complaints ${where}`,
    )
    .bind(...bindArgs)
    .first<{
      total: number;
      open_cnt: number;
      high_prio: number;
      in_progress: number;
      resolved: number;
      rejected: number;
      avg_hours: number | null;
    }>();

  const [deptRow, citizenRow, dupRow, aiRow] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS cnt FROM departments WHERE is_active = 1`).first<{ cnt: number }>(),
    db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'CITIZEN'`).first<{ cnt: number }>(),
    db.prepare(`SELECT COUNT(*) AS cnt FROM complaint_duplicates WHERE review_status = 'PENDING'`).first<{ cnt: number }>(),
    db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'COMPLETED' AND source = 'WORKERS_AI' THEN 1 ELSE 0 END) AS ai_live,
           SUM(CASE WHEN status = 'COMPLETED' AND source = 'HEURISTIC_FALLBACK' THEN 1 ELSE 0 END) AS ai_fallback,
           SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS ai_failed
         FROM ai_analyses`,
      )
      .first<{ ai_live: number; ai_fallback: number; ai_failed: number }>(),
  ]);

  return {
    totalComplaints: Number(row?.total ?? 0),
    openComplaints: Number(row?.open_cnt ?? 0),
    highPriorityComplaints: Number(row?.high_prio ?? 0),
    inProgressComplaints: Number(row?.in_progress ?? 0),
    resolvedComplaints: Number(row?.resolved ?? 0),
    rejectedComplaints: Number(row?.rejected ?? 0),
    avgResolutionHours: row?.avg_hours ? round1(Number(row.avg_hours)) : 0,
    departmentCount: Number(deptRow?.cnt ?? 0),
    citizenCount: Number(citizenRow?.cnt ?? 0),
    pendingDuplicates: Number(dupRow?.cnt ?? 0),
    aiCompletedCount: Number(aiRow?.ai_live ?? 0),
    aiFallbackCount: Number(aiRow?.ai_fallback ?? 0),
    aiFailedCount: Number(aiRow?.ai_failed ?? 0),
  };
}

export async function getCategoryStats(db: D1Database, departmentId?: string): Promise<CategoryStat[]> {
  const where = departmentId ? 'WHERE department_id = ?' : '';
  const bindArgs = departmentId ? [departmentId] : [];
  const rows = await db
    .prepare(
      `SELECT category,
              COUNT(*) AS count,
              SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved,
              SUM(CASE WHEN status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS open
       FROM complaints ${where}
       GROUP BY category
       ORDER BY count DESC`,
    )
    .bind(...bindArgs)
    .all<{ category: string; count: number; resolved: number; open: number }>();

  return (rows.results ?? []).map((r) => ({
    category: r.category,
    count: Number(r.count),
    resolved: Number(r.resolved),
    open: Number(r.open),
  }));
}

export async function getPriorityStats(db: D1Database, departmentId?: string): Promise<PriorityStat[]> {
  const where = departmentId ? 'WHERE department_id = ?' : '';
  const bindArgs = departmentId ? [departmentId] : [];
  const rows = await db
    .prepare(`SELECT severity_level AS severity, COUNT(*) AS count FROM complaints ${where} GROUP BY severity_level`)
    .bind(...bindArgs)
    .all<{ severity: SeverityLevel; count: number }>();

  const order: SeverityLevel[] = ['Critical', 'High', 'Medium', 'Low'];
  const lookup = new Map<SeverityLevel, number>();
  for (const r of rows.results ?? []) {
    lookup.set(r.severity, Number(r.count));
  }
  return order.map((severity) => ({ severity, count: lookup.get(severity) ?? 0 }));
}

export async function getDepartmentStats(db: D1Database): Promise<DepartmentStat[]> {
  const rows = await db
    .prepare(
      `SELECT d.id AS department_id,
              d.name AS department_name,
              COUNT(c.id) AS total,
              SUM(CASE WHEN c.id IS NOT NULL AND c.status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS open,
              SUM(CASE WHEN c.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS in_progress,
              SUM(CASE WHEN c.status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved,
              AVG(CASE WHEN c.resolved_at IS NOT NULL
                  THEN (julianday(c.resolved_at) - julianday(c.created_at)) * 24.0
                  ELSE NULL END) AS avg_hours
       FROM departments d
       LEFT JOIN complaints c ON c.department_id = d.id
       WHERE d.is_active = 1
       GROUP BY d.id
       ORDER BY total DESC`,
    )
    .all<{
      department_id: string;
      department_name: string;
      total: number;
      open: number;
      in_progress: number;
      resolved: number;
      avg_hours: number | null;
    }>();

  return (rows.results ?? []).map((r) => ({
    departmentId: r.department_id,
    departmentName: r.department_name,
    total: Number(r.total),
    open: Number(r.open),
    inProgress: Number(r.in_progress),
    resolved: Number(r.resolved),
    avgResolutionHours: r.avg_hours ? round1(Number(r.avg_hours)) : 0,
  }));
}

export async function getTrends(db: D1Database, departmentId?: string): Promise<TrendPoint[]> {
  const where = departmentId ? 'WHERE department_id = ?' : '';
  const bindArgs = departmentId ? [departmentId] : [];
  const submittedRows = await db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS cnt
       FROM complaints ${where}
       GROUP BY date ORDER BY date ASC`,
    )
    .bind(...bindArgs)
    .all<{ date: string; cnt: number }>();

  const resolvedWhere = departmentId
    ? 'WHERE resolved_at IS NOT NULL AND department_id = ?'
    : 'WHERE resolved_at IS NOT NULL';
  const resolvedRows = await db
    .prepare(
      `SELECT substr(resolved_at, 1, 10) AS date, COUNT(*) AS cnt
       FROM complaints ${resolvedWhere}
       GROUP BY date ORDER BY date ASC`,
    )
    .bind(...bindArgs)
    .all<{ date: string; cnt: number }>();

  const map = new Map<string, { submitted: number; resolved: number }>();
  for (const r of submittedRows.results ?? []) {
    map.set(r.date, { submitted: Number(r.cnt), resolved: 0 });
  }
  for (const r of resolvedRows.results ?? []) {
    const prev = map.get(r.date) ?? { submitted: 0, resolved: 0 };
    prev.resolved = Number(r.cnt);
    map.set(r.date, prev);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({ date, ...vals }));
}

export async function getLocalityHotspots(db: D1Database, departmentId?: string): Promise<LocalityHotspot[]> {
  const where = departmentId ? 'WHERE department_id = ?' : '';
  const bindArgs = departmentId ? [departmentId] : [];
  const rows = await db
    .prepare(
      `SELECT locality,
              COUNT(*) AS count,
              SUM(CASE WHEN status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS open,
              AVG(COALESCE(priority_override, priority_score)) AS avg_priority
       FROM complaints ${where}
       GROUP BY locality
       ORDER BY count DESC
       LIMIT 10`,
    )
    .bind(...bindArgs)
    .all<{ locality: string; count: number; open: number; avg_priority: number }>();

  return (rows.results ?? []).map((r) => ({
    locality: r.locality,
    count: Number(r.count),
    open: Number(r.open),
    avgPriority: round1(Number(r.avg_priority ?? 0)),
  }));
}
