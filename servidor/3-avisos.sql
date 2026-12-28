-- Notificações: celulares ligados, avisos já enviados e segredos. Tudo fora da API pública.
create table private.celulares (
  endpoint text primary key,
  user_id  uuid not null references auth.users(id) on delete cascade,
  p256dh   text not null,
  auth     text not null,
  visto    timestamptz not null default now()
);
create table private.enviados (
  casal uuid not null, papel text not null, chave text not null,
  quando timestamptz not null default now(),
  primary key (casal, papel, chave)
);
create table private.segredos (nome text primary key, valor text not null);
alter table private.celulares enable row level security;
alter table private.enviados  enable row level security;
alter table private.segredos  enable row level security;
revoke all on private.celulares, private.enviados, private.segredos from public, anon, authenticated;
insert into private.segredos values ('cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
create extension if not exists pg_cron;
create extension if not exists pg_net schema extensions;
select cron.schedule('avisos-9h', '0 12 * * *', $$
  select net.http_post(
    url := 'https://serakhpqyvrypkopmxxf.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select valor from private.segredos where nome = 'cron')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);
