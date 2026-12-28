/** Liga no Supabase o relógio que chama /api/rotinas a cada 15 minutos. O plano gratuito da hospedagem só chama uma vez por dia. */
import { conectar } from "./dono.mjs";
const { APP_URL, CRON_SECRET } = process.env;
if (!/^https:\/\//.test(APP_URL ?? "") || (CRON_SECRET?.length ?? 0) < 32) throw new Error("Faltam APP_URL (https) e CRON_SECRET");
const c = await conectar();
try {
  await c.query("create extension if not exists pg_cron; create extension if not exists pg_net");
  // O segredo fica no cofre do banco, não no texto da tarefa.
  const ja = (await c.query("select id from vault.secrets where name = 'relogio'")).rows[0];
  if (ja) await c.query("select vault.update_secret($1, $2)", [ja.id, CRON_SECRET]); else await c.query("select vault.create_secret($1, 'relogio')", [CRON_SECRET]);
  await c.query("select cron.schedule('rotinas', '*/15 * * * *', $1)", [`select net.http_get(url := '${new URL("/api/rotinas", APP_URL).href}', headers := jsonb_build_object('authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'relogio')), timeout_milliseconds := 60000)`]);
  await c.query("select cron.schedule('limpar-relogio', '0 5 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$)");
  console.log("Relógio ligado.");
} finally { await c.end(); }
