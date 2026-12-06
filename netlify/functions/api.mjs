// Netlify Function que atende todas as rotas /api/*
import { handle } from '../../server/app.mjs';

export default async (req, context) => handle(req, { ip: context?.ip });

export const config = {
  path: '/api/*',
};
