-- Notificação escrita à mão para um aparelho só (testes). Não é alcançável pelo app: só por quem administra o banco.
-- Para mandar: insert into privado.avulsos (aparelho, titulo, corpo) values (...); select privado.chamar_avisar();
create table privado.avulsos (
  id bigint generated always as identity primary key,
  aparelho uuid not null,
  titulo text not null,
  corpo text not null,
  criado timestamptz not null default now(),
  enviado timestamptz
);
alter table privado.avulsos enable row level security;

create function public.avulsos_pendentes()
returns json language sql security definer set search_path = '' as $$
  with marcadas as (
    update privado.avulsos a set enviado = now() from privado.inscricoes i
    where a.enviado is null and i.aparelho = a.aparelho
    returning a.titulo, a.corpo, i.endpoint, i.p256dh, i.auth
  )
  select coalesce(json_agg(json_build_object('tipo', 'avulso', 'titulo', titulo, 'corpo', corpo, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::json) from marcadas;
$$;
revoke execute on function public.avulsos_pendentes() from public, anon, authenticated;
grant execute on function public.avulsos_pendentes() to service_role;
