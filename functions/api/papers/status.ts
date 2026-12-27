import { paperStatus } from '../../../server/paper-status-api.ts'

export const onRequest: PagesFunction<{ NOTES_DB: D1Database }> = ({ request, env }) =>
  paperStatus(request, env.NOTES_DB)
