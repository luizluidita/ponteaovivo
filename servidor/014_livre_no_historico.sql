-- "Livre" numa faixa (fiscalização sem valor) passa a sair no histórico mesmo quando ninguém tinha marcado fiscalização antes.
-- Só troca a leitura: não apaga nem muda nenhuma marcação. Pode rodar mais de uma vez.
begin;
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
      select h.id, h.k, h.tipo, h.valor, h.t
      from privado.historico h where h.t > now() - interval '6 hours'
    ) x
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

commit;
