// Gera database/migrations/202612060002_seed_sanquim.sql a partir de seed-data.mjs
// Uso: npm run gen:seed   (apenas antes do primeiro deploy)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROLES, SCHOOL_YEARS, SUBJECTS, COURSES, SETTINGS } from './seed-data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lit = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const json = (v) => `${lit(JSON.stringify(v))}::jsonb`;
const bool = (v) => (v ? 'true' : 'false');

const out = [];
out.push('-- Gerado por scripts/gen-seed-sql.mjs — dados iniciais do Colégio Sanquim.');
out.push('-- Não edite depois do deploy: ajuste pelas telas do sistema.\n');

for (const [key, value] of Object.entries(SETTINGS)) {
  out.push(`INSERT INTO settings (key, value) VALUES (${lit(key)}, ${json(value)}) ON CONFLICT (key) DO NOTHING;`);
}
out.push('');
for (const r of ROLES) {
  out.push(`INSERT INTO roles (name, description, is_system, home, permissions) VALUES (${lit(r.name)}, ${lit(r.description)}, ${bool(r.is_system)}, ${lit(r.home)}, ${json(r.permissions)}) ON CONFLICT (name) DO NOTHING;`);
}
out.push('');
for (const y of SCHOOL_YEARS) {
  out.push(`INSERT INTO school_years (name, start_date, end_date, status, is_current) VALUES (${lit(y.name)}, ${lit(y.start_date)}, ${lit(y.end_date)}, ${lit(y.status)}, ${bool(y.is_current)}) ON CONFLICT (name) DO NOTHING;`);
}
out.push('');
for (const s of SUBJECTS) {
  out.push(`INSERT INTO subjects (code, name, area, workload_hours, syllabus, objectives, program, methodology, evaluation, bibliography) VALUES (${[s.code, s.name, s.area].map(lit).join(', ')}, ${s.workload_hours}, ${[s.syllabus, s.objectives, s.program, s.methodology, s.evaluation, s.bibliography].map(lit).join(', ')}) ON CONFLICT (code) DO NOTHING;`);
}
out.push('');
for (const c of COURSES) {
  out.push(`INSERT INTO courses (code, name, kind, description, target, duration, levels, shifts, terms, grading, is_free, color) VALUES (${[c.code, c.name, c.kind, c.description, c.target, c.duration].map(lit).join(', ')}, ${json(c.levels)}, ${json(c.shifts)}, ${json(c.terms)}, ${json(c.grading)}, ${bool(c.is_free !== false)}, ${lit(c.color)}) ON CONFLICT (code) DO NOTHING;`);
}
out.push('');
for (const c of COURSES) {
  c.levels.forEach((level) => {
    c.matrix.forEach((code, pos) => {
      out.push(`INSERT INTO course_subjects (course_id, subject_id, level, workload_hours, position) SELECT c.id, s.id, ${lit(level)}, s.workload_hours, ${pos} FROM courses c, subjects s WHERE c.code = ${lit(c.code)} AND s.code = ${lit(code)} ON CONFLICT DO NOTHING;`);
    });
  });
}

const file = path.join(root, 'database/migrations/202612060002_seed_sanquim.sql');
writeFileSync(file, out.join('\n') + '\n');
console.log('Gerado:', path.relative(root, file), `(${out.length} linhas)`);
