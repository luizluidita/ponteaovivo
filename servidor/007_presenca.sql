-- Quantas pessoas estão com o app aberto agora e quantas marcaram algo na última hora.
-- Cada celular com o app na tela avisa a cada 30 segundos; sem aviso por 75 segundos, deixa de contar.
begin;
create table privado.presentes (
  aparelho uuid primary key, -- o mesmo código sorteado das marcações; nunca é devolvido ao app
  visto timestamptz not null default now()
);
create index presentes_visto on privado.presentes (visto);
alter table privado.presentes enable row level security;

-- Anota que este aparelho está (ou saiu) e devolve as duas contagens, incluindo ele.
create function public.presenca(p_aparelho uuid, p_saiu boolean default false)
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
  return json_build_object(
    'agora', (select count(*) from privado.presentes where visto > now() - interval '75 seconds'),
    'marcaram', (select count(distinct aparelho) from privado.votos
      where t > now() - interval '1 hour' and tipo in ('cor', 'fila', 'policia')));
end $$;
revoke execute on function public.presenca(uuid, boolean) from public;
grant execute on function public.presenca(uuid, boolean) to anon;
commit;
