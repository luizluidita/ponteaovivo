-- Quantos celulares abriram o app, marcaram algo e instalaram, por dia. Só aparece no painel (recados.html), com a senha.
-- Guarda só o código sorteado do aparelho e a hora; nada de endereço de rede, cidade ou localização.
-- Pode rodar mais de uma vez. O app continua igual para quem usa.
begin;

create table if not exists privado.acessos (
  dia date not null, -- dia no Brasil
  aparelho uuid not null,
  chegou timestamptz not null default now(),
  visto timestamptz not null default now(),
  marcou boolean not null default false,
  primary key (dia, aparelho)
);
create table if not exists privado.instalados (
  aparelho uuid primary key,
  t timestamptz not null default now()
);
-- Aparelhos que já abriram o painel: são de quem cuida do app e ficam fora da contagem.
create table if not exists privado.da_casa (aparelho uuid primary key);
alter table privado.acessos enable row level security;
alter table privado.instalados enable row level security;
alter table privado.da_casa enable row level security;
alter table privado.teste add column if not exists contando_desde timestamptz not null default now();

create or replace function privado.hoje()
returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Robôs que se identificam e as nossas simulações. "Cubot" é marca de celular, não robô.
create or replace function privado.robo()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', '')
    ~* '(^|[^u])bot|crawl|spider|headless|lighthouse|inspectiontool|sim/';
$$;

-- A mesma de servidor/007, agora anotando também o acesso do dia.
create or replace function public.presenca(p_aparelho uuid, p_saiu boolean default false)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if p_aparelho is null then raise exception 'aparelho obrigatório'; end if;
  -- "skip locked": duas pessoas limpando ao mesmo tempo não esperam uma pela outra.
  delete from privado.presentes where aparelho in (
    select aparelho from privado.presentes where visto < now() - interval '10 minutes' for update skip locked);
  if p_saiu then
    delete from privado.presentes where aparelho = p_aparelho;
  else
    if (select count(*) from privado.presentes) > 5000 then
      raise exception 'gente demais agora' using errcode = 'PT429';
    end if;
    insert into privado.presentes (aparelho) values (p_aparelho)
    on conflict (aparelho) do update set visto = now();
  end if;
  update privado.acessos set visto = now() where dia = privado.hoje() and aparelho = p_aparelho;
  if not found and not coalesce(p_saiu, false) and not privado.robo()
    and (select count(*) from privado.acessos where dia = privado.hoje()) < 20000 then
    insert into privado.acessos (dia, aparelho) values (privado.hoje(), p_aparelho) on conflict do nothing;
  end if;
  return json_build_object(
    'agora', (select count(*) from privado.presentes where visto > now() - interval '75 seconds'),
    'marcaram', (select count(distinct aparelho) from privado.votos
      where t > now() - interval '1 hour' and tipo in ('cor', 'fila', 'policia')));
end $$;
revoke execute on function public.presenca(uuid, boolean) from public;
grant execute on function public.presenca(uuid, boolean) to anon;

-- As marcações somem depois de um dia; aqui fica só que o aparelho marcou algo naquele dia.
create or replace function privado.anotar_marcou()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update privado.acessos set marcou = true where dia = privado.hoje() and aparelho = new.aparelho and not marcou;
  return null;
end $$;
drop trigger if exists acesso_marcou on privado.votos;
create trigger acesso_marcou after insert or update on privado.votos
  for each row when (new.tipo in ('cor', 'fila', 'policia')) execute function privado.anotar_marcou();

-- O app avisa quando foi instalado ou aberto pelo ícone. Cada aparelho conta uma vez.
create or replace function public.instalou(p_aparelho uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_aparelho is null then raise exception 'aparelho obrigatório'; end if;
  if privado.robo() or (select count(*) from privado.instalados) >= 50000 then return; end if;
  insert into privado.instalados (aparelho) values (p_aparelho) on conflict do nothing;
end $$;

-- Quem passou menos de 5 segundos e não marcou nem instalou fica de fora: são quase sempre robôs que se passam por celular.
-- p_aparelho: o aparelho que está abrindo o painel.
create or replace function public.ler_acessos(p_senha text, p_aparelho uuid default null)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if not privado.senha_certa(p_senha) then raise exception 'senha errada' using errcode = 'PT403'; end if;
  if p_aparelho is not null then insert into privado.da_casa values (p_aparelho) on conflict do nothing; end if;
  return (
    with a as (
      select x.* from privado.acessos x
      where (visto - chegou >= interval '5 seconds' or marcou or exists (select 1 from privado.instalados i where i.aparelho = x.aparelho))
        and not exists (select 1 from privado.da_casa c where c.aparelho = x.aparelho)
    ), i as (
      select x.aparelho, (t at time zone 'America/Sao_Paulo')::date as dia from privado.instalados x
      where not exists (select 1 from privado.da_casa c where c.aparelho = x.aparelho)
    )
    select json_build_object(
      'desde', (select contando_desde from privado.teste),
      'total', json_build_object('abriram', (select count(distinct aparelho) from a),
        'marcaram', (select count(distinct aparelho) from a where marcou), 'instalaram', (select count(*) from i)),
      'dias', (select json_agg(json_build_object('dia', d.dia,
          'abriram', (select count(*) from a where a.dia = d.dia),
          'marcaram', (select count(*) from a where a.dia = d.dia and marcou),
          'instalaram', (select count(*) from i where i.dia = d.dia)) order by d.dia desc)
        from (select generate_series(greatest(privado.hoje() - 6, (select (contando_desde at time zone 'America/Sao_Paulo')::date from privado.teste)), privado.hoje(), interval '1 day')::date as dia) d)));
end $$;

revoke execute on function privado.hoje(), privado.robo(), privado.anotar_marcou(), public.instalou(uuid), public.ler_acessos(text, uuid) from public;
grant execute on function public.instalou(uuid), public.ler_acessos(text, uuid) to anon;
commit;
notify pgrst, 'reload schema';
