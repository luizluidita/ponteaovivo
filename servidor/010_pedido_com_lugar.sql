-- O pedido de atualização passa a dizer o que a pessoa quer saber e onde: 'cor:direita' (trânsito) ou 'policia:direita' (fiscalização segurando a fila).
-- Não apaga nem muda nenhuma marcação, e o app antigo continua funcionando com o pedido geral ('sim'). Pode rodar mais de uma vez.
begin;

alter table privado.votos drop constraint if exists votos_check;
alter table privado.votos
  add constraint votos_check check ((tipo = 'pedido') = (k like '%/pedido') and case tipo
    when 'cor' then valor is not null and valor in ('verde', 'amarelo', 'vermelho')
    when 'fila' then valor is null or valor in ('30m', '1h', '2h', '3h+')
    when 'policia' then valor is null or valor in ('sim', 'prf', 'receita', 'transito')
    when 'pedido' then valor is not null and (valor = 'sim' or (valor ~ '^(cor|policia):[a-z]+$'
      and split_part(k, '/', 2) || '/' || split_part(valor, ':', 2) ~ '^(carro/(esquerda|direita|ponte|acesso)|moto/(faixa|ponte|acesso)|pe/(passarela|ponte|acesso))$'))
    else false end);

-- A marcação c responde ao pedido? No geral, o trânsito de qualquer luz da tela; senão, só aquilo naquele lugar.
create or replace function privado.responde(p_k text, p_valor text, c_k text, c_tipo text)
returns boolean language sql immutable set search_path = '' as $$
  select case when p_valor = 'sim' then c_tipo = 'cor' and starts_with(c_k, left(p_k, -6))
    else c_tipo = split_part(p_valor, ':', 1) and c_k = left(p_k, -6) || split_part(p_valor, ':', 2) end;
$$;
revoke execute on function privado.responde(text, text, text, text) from public;

-- Quem avisar agora: igual a antes (servidor/003), mas respeitando o lugar do pedido.
create or replace function public.avisos_pendentes()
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
    select distinct on (p.aparelho) p.aparelho, left(p.k, -7) as tela, p.t, c.k, c.tipo, c.valor
    from privado.votos p
    join privado.inscricoes i on i.aparelho = p.aparelho
    join privado.votos c on privado.responde(p.k, p.valor, c.k, c.tipo) and c.aparelho <> p.aparelho
      and c.t > p.t and c.t < p.t + interval '20 minutes'
    where p.tipo = 'pedido' and p.t > now() - interval '30 minutes'
      and (i.respondido is null or p.t > i.respondido + interval '5 seconds')
    order by p.aparelho, p.t, c.t
  ), marcadas as (
    update privado.inscricoes i set respondido = s.t from respostas s where i.aparelho = s.aparelho
    returning i.endpoint, i.p256dh, i.auth, s.tela, s.k, s.tipo, s.valor
  )
  select jsonb_agg(jsonb_build_object('tipo', 'resposta', 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth,
    'tela', tela, 'ponto', split_part(k, '/', 3), 'sobre', tipo, 'cor', valor)) into parte from marcadas;
  lista := lista || coalesce(parte, '[]');

  if extract(hour from now() at time zone 'America/Sao_Paulo') between 5 and 21 then
    for r in
      select left(p.k, -7) as tela, count(*) as n, array_agg(p.aparelho) as quem, (array_agg(p.valor order by p.t desc))[1] as valor
      from privado.votos p
      where p.tipo = 'pedido' and p.t > now() - interval '20 minutes'
        and not exists (select 1 from privado.votos c where privado.responde(p.k, p.valor, c.k, c.tipo) and c.t > p.t)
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
        'tela', r.tela, 'n', r.n, 'valor', r.valor)) into parte from marcadas;
      lista := lista || coalesce(parte, '[]');
    end loop;
  end if;
  return lista;
end $$;

-- A resposta sobre fiscalização também acorda o envio.
drop trigger if exists avisar on privado.votos;
create trigger avisar after insert or update on privado.votos
  for each row when (new.tipo in ('pedido', 'cor', 'policia')) execute function privado.ao_votar();

commit;
