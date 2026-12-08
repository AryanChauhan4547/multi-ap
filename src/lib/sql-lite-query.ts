export type DataRow = Record<string, string | number>

export interface SqlQueryResult {
  headers: string[]
  rows: DataRow[]
  error?: string
}

/**
 * Safe read-only in-memory SELECT / WHERE / ORDER BY / LIMIT evaluator over uploaded datasets.
 * Zero access to application PostgreSQL database.
 */
export function runReadOnlyDatasetSql(
  headers: string[],
  rows: DataRow[],
  sql: string,
): SqlQueryResult {
  const clean = sql.trim().replace(/;+$/, '')
  const match = /^SELECT\s+(.+?)\s+FROM\s+dataset(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+([A-Za-z0-9_]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i.exec(clean)
  if (!match) {
    return {
      headers: [],
      rows: [],
      error: 'Syntax: SELECT * | col1,col2 FROM dataset [WHERE col op value] [ORDER BY col ASC|DESC] [LIMIT n]',
    }
  }

  const [, selectPart, wherePart, orderCol, orderDir, limitPart] = match
  const selectedCols =
    selectPart.trim() === '*'
      ? headers
      : selectPart.split(',').map((c) => c.trim()).filter((c) => headers.includes(c))

  if (!selectedCols.length) {
    return { headers: [], rows: [], error: 'No matching columns in SELECT clause.' }
  }

  let out = [...rows]
  if (wherePart) {
    const cond = /^([A-Za-z0-9_]+)\s*(=|!=|>|<|>=|<=|~)\s*(.+)$/.exec(wherePart.trim())
    if (!cond) {
      return { headers: [], rows: [], error: 'WHERE supports: col (=, !=, >, <, >=, <=, ~) value' }
    }
    const [, col, op, rawVal] = cond
    const valStr = rawVal.trim().replace(/^['"]|['"]$/g, '')
    const valNum = Number(valStr)
    out = out.filter((r) => {
      const cell = r[col]
      if (cell === undefined) return false
      if (op === '~') return String(cell).toLowerCase().includes(valStr.toLowerCase())
      if (op === '=') return String(cell).toLowerCase() === valStr.toLowerCase()
      if (op === '!=') return String(cell).toLowerCase() !== valStr.toLowerCase()
      const numCell = typeof cell === 'number' ? cell : Number(cell)
      if (Number.isNaN(numCell) || Number.isNaN(valNum)) return false
      if (op === '>') return numCell > valNum
      if (op === '<') return numCell < valNum
      if (op === '>=') return numCell >= valNum
      if (op === '<=') return numCell <= valNum
      return false
    })
  }

  if (orderCol && headers.includes(orderCol)) {
    const desc = orderDir?.toUpperCase() === 'DESC'
    out.sort((a, b) => {
      const av = a[orderCol]
      const bv = b[orderCol]
      if (typeof av === 'number' && typeof bv === 'number') return desc ? bv - av : av - bv
      return desc ? String(bv ?? '').localeCompare(String(av ?? '')) : String(av ?? '').localeCompare(String(bv ?? ''))
    })
  }

  const limit = limitPart ? Math.min(200, Math.max(1, Number(limitPart))) : 50
  const projected = out.slice(0, limit).map((r) => {
    const obj: DataRow = {}
    for (const c of selectedCols) obj[c] = r[c] ?? ''
    return obj
  })
  return { headers: selectedCols, rows: projected }
}

export function evaluateExcelFormula(
  rows: DataRow[],
  formula: string,
): { result: string; explanation: string; error?: string } {
  const clean = formula.trim().replace(/^=/, '')
  const fnMatch = /^(SUM|AVERAGE|MIN|MAX|COUNT)\(([^)]+)\)$/i.exec(clean)
  if (!fnMatch) {
    return {
      result: '',
      explanation: 'Supported dataset formulas: =SUM(Col), =AVERAGE(Col), =MIN(Col), =MAX(Col), =COUNT(Col)',
      error: 'Unsupported or invalid formula syntax.',
    }
  }
  const fn = fnMatch[1].toUpperCase()
  const col = fnMatch[2].trim()
  const vals = rows.map((r) => r[col]).filter((v): v is number => typeof v === 'number' && !Number.isNaN(v))
  if (fn === 'COUNT') {
    const nonEmpty = rows.filter((r) => r[col] !== undefined && r[col] !== '').length
    return { result: String(nonEmpty), explanation: `Counts non-empty cells in column "${col}" (${nonEmpty} of ${rows.length} rows).` }
  }
  if (!vals.length) {
    return { result: '', explanation: '', error: `No numeric values found in column "${col}".` }
  }
  const sum = vals.reduce((a, b) => a + b, 0)
  const res =
    fn === 'SUM' ? sum :
    fn === 'AVERAGE' ? sum / vals.length :
    fn === 'MIN' ? Math.min(...vals) : Math.max(...vals)
  return {
    result: Number.isInteger(res) ? String(res) : res.toFixed(2),
    explanation: `Evaluated ${fn}(${col}) across ${vals.length} numeric rows.`,
  }
}
