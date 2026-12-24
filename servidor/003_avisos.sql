-- Avisos com o app fechado (Web Push), só para quem aceitar.
-- Uma marcação ou um pedido chama a função "avisar" (servidor/avisar/index.ts), que pergunta aqui a quem mandar.
create extension if not exists pg_net with schema extensions;

create table privado.inscricoes (
  aparelho uuid primary key,
  endpoint text not null unique check (length(endpoint) < 1000 and
    endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+(google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}=*$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,30}=*$'),
  pedidos boolean not null default true,    -- quer saber quando alguém pede atualização
  desde timestamptz not null default now(),
  confirmar boolean not null default true,  -- ainda falta o aviso "avisos ligados"
  ultimo_pedido timestamptz,                -- último aviso de pedido, para não incomodar
  respondido timestamptz                    -- hora do pedido cuja resposta já foi avisada
);
create table privado.anunciados (tela text primary key, t timestamptz not null);
create table privado.chaves (nome text primary key, valor text not null);
insert into privado.chaves values ('senha', gen_random_uuid()::text); -- só o banco e a função "avisar" conhecem
alter table privado.inscricoes enable row level security;
alter table privado.anunciados enable row level security;
alter table privado.chaves enable row level security;

-- Acorda a função "avisar". Um problema aqui nunca pode impedir a marcação nem a inscrição.
create function privado.chamar_avisar()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://sdjjupwlfqnlctnstxxl.supabase.co/functions/v1/avisar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-senha', (select valor from privado.chaves where nome = 'senha')),
    timeout_milliseconds := 10000);
exception when others then
  raise warning 'avisar: %', sqlerrm;
end $$;

create function public.inscrever(p_aparelho uuid, p_endpoint text, p_p256dh text, p_auth text, p_pedidos boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from privado.inscricoes) >= 5000 then raise exception 'muitas inscrições'; end if;
  delete from privado.inscricoes where endpoint = p_endpoint and aparelho <> p_aparelho;
  insert into privado.inscricoes (aparelho, endpoint, p256dh, auth, pedidos)
  values (p_aparelho, p_endpoint, p_p256dh, p_auth, p_pedidos)
  on conflict (aparelho) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, pedidos = excluded.pedidos;
  if exists (select 1 from privado.inscricoes where aparelho = p_aparelho and confirmar) then perform privado.chamar_avisar(); end if;
end $$;

create function public.desinscrever(p_aparelho uuid)
returns void language sql security definer set search_path = '' as $$
  delete from privado.inscricoes where aparelho = p_aparelho;
$$;

-- Quem avisar agora. Cada aviso sai uma vez só: a consulta já anota que foi mandado.
-- Pedido: no máximo um aviso a cada 20 min por tela e a cada 30 min por aparelho, das 5h às 22h.
-- Resposta: só para quem pediu, a qualquer hora.
create function public.avisos_pendentes()
returns json language plpgsql security definer set search_path = '' as $$
declare
  lista jsonb := '[]';
  parte jsonb;
  r record;
begin
  perform pg_advisory_xact_lock(7291);

  with marcadas as (
    update privado.inscricoes set confirmar = false where confirmar returning endpoint, p256dh, auth
  )
  select jsonb_agg(jsonb_build_object('tipo', 'ligado', 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) into parte from marcadas;
  lista := lista || coalesce(parte, '[]');

  with respostas as (
    select distinct on (p.aparelho) p.aparelho, left(p.k, -7) as tela, p.t, c.k, c.valor
    from privado.votos p
    join privado.inscricoes i on i.aparelho = p.aparelho
    join privado.votos c on c.tipo = 'cor' and starts_with(c.k, left(p.k, -6)) and c.aparelho <> p.aparelho
      and c.t > p.t and c.t < p.t + interval '20 minutes'
    where p.tipo = 'pedido' and p.t > now() - interval '30 minutes'
      and (i.respondido is null or p.t > i.respondido + interval '5 seconds')
    order by p.aparelho, p.t, c.t
  ), marcadas as (
    update privado.inscricoes i set respondido = s.t from respostas s where i.aparelho = s.aparelho
    returning i.endpoint, i.p256dh, i.auth, s.tela, s.k, s.valor
  )
  select jsonb_agg(jsonb_build_object('tipo', 'resposta', 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth,
    'tela', tela, 'ponto', split_part(k, '/', 3), 'cor', valor)) into parte from marcadas;
  lista := lista || coalesce(parte, '[]');

  if extract(hour from now() at time zone 'America/Sao_Paulo') between 5 and 21 then
    for r in
      select left(p.k, -7) as tela, count(*) as n, array_agg(p.aparelho) as quem
      from privado.votos p
      where p.tipo = 'pedido' and p.t > now() - interval '20 minutes'
        and not exists (select 1 from privado.votos c where c.tipo = 'cor' and starts_with(c.k, left(p.k, -6)) and c.t > p.t)
      group by 1
    loop
      insert into privado.anunciados as a values (r.tela, now())
      on conflict (tela) do update set t = now() where a.t < now() - interval '20 minutes';
      continue when not found;
      with marcadas as (
        update privado.inscricoes set ultimo_pedido = now()
        where pedidos and aparelho <> all (r.quem) and (ultimo_pedido is null or ultimo_pedido < now() - interval '30 minutes')
        returning endpoint, p256dh, auth
      )
      select jsonb_agg(jsonb_build_object('tipo', 'pedido', 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth,
        'tela', r.tela, 'n', r.n)) into parte from marcadas;
      lista := lista || coalesce(parte, '[]');
    end loop;
  end if;
  return lista;
end $$;

create function public.push_sumiu(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from privado.inscricoes where endpoint = p_endpoint;
$$;

-- Chaves do envio: a primeira chamada grava as que a função gerou; as seguintes devolvem as mesmas.
create function public.chaves_push(p_novas text default null)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if p_novas is not null then
    insert into privado.chaves values ('vapid', p_novas) on conflict do nothing;
  end if;
  return (select json_object_agg(nome, valor) from privado.chaves);
end $$;

revoke execute on function public.inscrever(uuid, text, text, text, boolean), public.desinscrever(uuid),
  public.avisos_pendentes(), public.push_sumiu(text), public.chaves_push(text) from public, anon, authenticated;
grant execute on function public.inscrever(uuid, text, text, text, boolean), public.desinscrever(uuid) to anon;
grant execute on function public.avisos_pendentes(), public.push_sumiu(text), public.chaves_push(text) to service_role;

create function privado.ao_votar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from privado.inscricoes)
    and (new.tipo = 'pedido' or exists (select 1 from privado.votos p where p.tipo = 'pedido' and p.t > now() - interval '30 minutes'
      and starts_with(new.k, left(p.k, -6)))) then
    perform privado.chamar_avisar();
  end if;
  return null;
end $$;
revoke execute on function privado.chamar_avisar(), privado.ao_votar() from public;
create trigger avisar after insert or update on privado.votos
  for each row when (new.tipo in ('pedido', 'cor')) execute function privado.ao_votar();
