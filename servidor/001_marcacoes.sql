-- Marcações compartilhadas do Ponte ao Vivo.
-- A tabela fica fora da API; o app só alcança as funções ler, votar e apagar.
-- O código do aparelho é sorteado no celular, não identifica ninguém e nunca é devolvido.

create schema if not exists privado;
revoke all on schema privado from public;

create table privado.votos (
  k text not null check (k ~ '^(foz|cde)/(carro/(esquerda|direita|ponte|acesso)|moto/(faixa|ponte|acesso)|pe/(passarela|ponte|acesso))$'),
  tipo text not null,
  aparelho uuid not null,
  valor text,
  t timestamptz not null,
  recebido timestamptz not null default now(),
  primary key (k, tipo, aparelho),
  -- Valor vazio em fila e polícia quer dizer "não tem mais".
  check (case tipo
    when 'cor' then valor is not null and valor in ('verde', 'amarelo', 'vermelho')
    when 'fila' then valor is null or valor in ('30m', '1h', '2h', '3h+')
    when 'policia' then valor is null or valor = 'sim'
    else false end)
);
create index votos_t on privado.votos (t);
create index votos_recebido on privado.votos (recebido);
alter table privado.votos enable row level security;

-- p_ha: há quantos segundos a pessoa marcou (marcação feita sem internet ou desfeita).
create function public.votar(p_aparelho uuid, p_k text, p_tipo text, p_valor text, p_ha integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_aparelho is null then raise exception 'aparelho obrigatório'; end if;
  if p_ha >= 86400 then return; end if;
  if (select count(*) from privado.votos where recebido > now() - interval '1 minute') > 1000 then
    raise exception 'muitas marcações agora' using errcode = 'PT429'; -- vira HTTP 429, e o app tenta de novo
  end if;
  delete from privado.votos where t < now() - interval '24 hours';
  insert into privado.votos (k, tipo, aparelho, valor, t)
  values (p_k, p_tipo, p_aparelho, p_valor, now() - make_interval(secs => greatest(coalesce(p_ha, 0), 0)))
  on conflict (k, tipo, aparelho) do update set valor = excluded.valor, t = excluded.t, recebido = now();
end $$;

create function public.apagar(p_aparelho uuid, p_k text, p_tipo text)
returns void language sql security definer set search_path = '' as $$
  delete from privado.votos where aparelho = p_aparelho and k = p_k and tipo = p_tipo;
$$;

-- Marcações dos outros aparelhos: todas da última hora e, das mais antigas, só a mais recente de cada luz.
create function public.ler(p_aparelho uuid)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('k', k, 'tipo', tipo, 'valor', valor,
    'ha', greatest(0, floor(extract(epoch from now() - t)))::int)), '[]'::json)
  from (
    select v.*, row_number() over (partition by k, tipo order by t desc) as n
    from privado.votos v
    where aparelho is distinct from p_aparelho and t > now() - interval '24 hours'
  ) x
  where t > now() - interval '1 hour' or n = 1;
$$;

revoke execute on function public.votar(uuid, text, text, text, integer), public.apagar(uuid, text, text), public.ler(uuid) from public;
grant execute on function public.votar(uuid, text, text, text, integer), public.apagar(uuid, text, text), public.ler(uuid) to anon;
