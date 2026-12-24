-- Histórico curto da ponte: o que foi marcado nas últimas horas, para quem acabou de abrir o app.
-- privado.votos guarda só a última marcação de cada aparelho; aqui fica a sequência, por no máximo 24 horas.
begin;
create table privado.historico (
  id bigint generated always as identity primary key,
  k text not null,
  tipo text not null,
  aparelho uuid not null, -- só para corrigir ou apagar; nunca é devolvido ao app
  valor text,
  t timestamptz not null
);
create index historico_t on privado.historico (t);
create index historico_aparelho on privado.historico (aparelho, k, tipo, t);
alter table privado.historico enable row level security;

-- Um problema aqui nunca pode impedir a marcação.
create function privado.anotar_historico()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Tirada em poucos minutos, foi engano e sai do histórico. Mais tarde, a marcação era verdadeira e fica.
    if old.t > now() - interval '10 minutes' then
      delete from privado.historico h where h.aparelho = old.aparelho and h.k = old.k and h.tipo = old.tipo and h.t = old.t;
    end if;
    return null;
  end if;
  delete from privado.historico where t < now() - interval '24 hours';
  -- Trocar de ideia em até 2 minutos corrige a marcação anterior; desfazer (hora mais antiga) apaga a desfeita.
  delete from privado.historico h where h.aparelho = new.aparelho and h.k = new.k and h.tipo = new.tipo
    and h.t > new.t - interval '2 minutes';
  insert into privado.historico (k, tipo, aparelho, valor, t) values (new.k, new.tipo, new.aparelho, new.valor, new.t);
  return null;
exception when others then
  raise warning 'historico: %', sqlerrm;
  return null;
end $$;
revoke execute on function privado.anotar_historico() from public;
create trigger historico_marcou after insert or update on privado.votos
  for each row when (new.tipo in ('cor', 'fila', 'policia')) execute function privado.anotar_historico();
create trigger historico_tirou after delete on privado.votos
  for each row when (old.tipo in ('cor', 'fila', 'policia')) execute function privado.anotar_historico();

-- As últimas 6 horas, da mais nova para a mais antiga, sem dizer de qual aparelho veio.
create function public.historico()
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('k', k, 'tipo', tipo, 'valor', valor,
    'ha', greatest(0, floor(extract(epoch from now() - t)))::int) order by t desc), '[]'::json)
  from (select * from privado.historico where t > now() - interval '6 hours' order by t desc limit 500) x;
$$;
revoke execute on function public.historico() from public;
grant execute on function public.historico() to anon;

-- Começa com o que ainda está guardado.
insert into privado.historico (k, tipo, aparelho, valor, t)
  select k, tipo, aparelho, valor, t from privado.votos where tipo in ('cor', 'fila', 'policia') and t > now() - interval '24 hours';
commit;
