import { researchFeatured } from '../../../server/research-featured-api.ts'

export const onRequest: PagesFunction<{ NOTES_DB: D1Database }> = ({ request, env }) =>
  researchFeatured(request, env.NOTES_DB)
