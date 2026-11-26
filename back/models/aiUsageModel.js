'use strict'

const { pool } = require('../db/db')

exports.recordRequest = async ({ model, status, success, usage }) => {
    const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null
    await pool.query(`INSERT INTO ai_requests (model, http_status, success, input_tokens, output_tokens, total_tokens)
        VALUES ($1, $2, $3, $4, $5, $6)`, [model, status, success,
        count(usage?.promptTokenCount), count(usage?.candidatesTokenCount), count(usage?.totalTokenCount)])
}

exports.getUsage = async () => {
    const { rows } = await pool.query(`SELECT NOW() AS checked_at, MIN(created_at) AS tracking_since,
        COUNT(*) FILTER (WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'))::int AS daily,
        COUNT(*) FILTER (WHERE created_at >= (date_trunc('month', NOW() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'))::int AS monthly,
        COUNT(*) FILTER (WHERE NOT success)::int AS failed,
        COUNT(*) FILTER (WHERE http_status = 429)::int AS rate_limited,
        COUNT(*) FILTER (WHERE total_tokens IS NOT NULL)::int AS measured,
        COUNT(*)::int AS requests,
        COALESCE(SUM(input_tokens), 0)::float8 AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::float8 AS output_tokens,
        COALESCE(SUM(total_tokens), 0)::float8 AS total_tokens
        FROM ai_requests`)
    return rows[0]
}
