-- O histórico devolvia só as 500 marcações mais novas: com muita gente marcando, isso cobria menos de 6 horas.
-- Agora devolve as 6 horas inteiras, mas só as marcações que o app chega a mostrar em cada momento de 10 minutos.
-- Só troca a leitura: não apaga nem muda nenhuma marcação, e o app no ar continua igual. Pode rodar mais de uma vez.
begin;

-- Separa as marcações em momentos, como o app faz (momentos(), em app.js): um momento vai até 10 minutos depois da primeira marcação.
create or replace function privado.historico_momentos()
returns table (id bigint, k text, tipo text, valor text, t timestamptz, inicio timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  tela text;
  comeco timestamptz;
begin
  for r in
    select x.*, left(x.k, length(x.k) - position('/' in reverse(x.k))) as onde
    from (
      select h.id, h.k, h.tipo, h.valor, h.t, lag(h.valor) over (partition by h.k, h.tipo order by h.t, h.id) as antes
      from privado.historico h where h.t > now() - interval '6 hours'
    ) x
    where x.tipo <> 'policia' or x.valor is not null or x.antes is not null -- "polícia saiu" só interessa se havia polícia
    order by onde, x.t, x.id
  loop
    if tela is distinct from r.onde or r.t - comeco > interval '10 minutes' then
      tela := r.onde;
      comeco := r.t;
    end if;
    id := r.id; k := r.k; tipo := r.tipo; valor := r.valor; t := r.t; inicio := comeco;
    return next;
  end loop;
end $$;
revoke execute on function privado.historico_momentos() from public;

create or replace function public.historico()
returns json language sql stable security definer set search_path = '' as $$
  with m as (
    select *, left(k, length(k) - position('/' in reverse(k))) as onde from privado.historico_momentos()
  ), n as (
    select *,
      row_number() over (partition by onde, inicio order by t, id) as ordem,
      -- Em cada momento vale a última marcação da luz; na polícia, a última que viu e a última que disse que saiu.
      row_number() over (partition by k, tipo, inicio, tipo = 'policia' and valor is null order by t desc, id desc) as de_tras,
      -- Um "fluindo" depois da fila tira a fila.
      max(t) filter (where tipo = 'cor' and valor = 'verde') over (partition by k, inicio) as fluiu
    from m
  )
  select coalesce(json_agg(json_build_object('k', k, 'tipo', tipo, 'valor', valor,
    'ha', greatest(0, floor(extract(epoch from now() - t)))::int) order by t desc, id desc), '[]'::json)
  from n
  where ordem = 1 -- marca o começo do momento
    or (de_tras = 1 and not (tipo = 'fila' and coalesce(fluiu > t, false)));
$$;
revoke execute on function public.historico() from public;
grant execute on function public.historico() to anon;

commit;
