-- Chave do teste beta: aberto ou encerrado. Quem muda é a página recados.html, com a mesma senha do link dos feedbacks.
-- Encerrado, o servidor recusa tudo que vem do app (HTTP 423), inclusive de versões antigas ou abertas sem internet, e nenhum aviso sai.
-- Só passa quem manda a senha no cabeçalho x-entrada: o celular em que a página recados.html abriu o app.
-- Rodar isto não encerra nada: o teste começa aberto. Pode rodar mais de uma vez.
-- Para tirar a trava: alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
begin;

create table if not exists privado.teste (
  unico boolean primary key default true check (unico),
  aberto boolean not null default true,
  desde timestamptz not null default now()
);
insert into privado.teste default values on conflict do nothing;
alter table privado.teste enable row level security;

-- Inscrições de aviso de quem estava no teste: saem da lista ao encerrar e voltam ao abrir.
create table if not exists privado.inscricoes_guardadas (like privado.inscricoes including defaults);
alter table privado.inscricoes_guardadas enable row level security;

-- O mesmo resumo (sha256) de ler_feedback, em servidor/011.
create or replace function privado.senha_certa(p_senha text)
returns boolean language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_senha, ''), 'UTF8')), 'hex') = '8cbd4208e4bd268f9d52e8687aa63c7926c62252a599ac2ae7c7315fabca3957';
$$;
revoke execute on function privado.senha_certa(text) from public;

-- Roda antes de cada chamada da API.
create or replace function public.conferir_entrada()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce((select aberto from privado.teste), true) then return; end if;
  if current_setting('role', true) not in ('anon', 'authenticated') then return; end if; -- a função "avisar" continua entrando
  if current_setting('request.path', true) ~ '(^|/)rpc/(teste|ler_feedback)$' then return; end if; -- estas duas já pedem a senha
  if privado.senha_certa(nullif(current_setting('request.headers', true), '')::json ->> 'x-entrada') then return; end if;
  raise exception 'teste encerrado' using errcode = 'PT423';
end $$;
revoke execute on function public.conferir_entrada() from public;
grant execute on function public.conferir_entrada() to anon, authenticated, service_role;

-- Sem p_aberto, só diz como está.
create or replace function public.teste(p_senha text, p_aberto boolean default null)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if not privado.senha_certa(p_senha) then raise exception 'senha errada' using errcode = 'PT403'; end if;
  update privado.teste set aberto = p_aberto, desde = now() where unico and aberto <> p_aberto;
  if found and p_aberto then
    insert into privado.inscricoes select * from privado.inscricoes_guardadas on conflict do nothing;
    delete from privado.inscricoes_guardadas where aparelho is not null;
  elsif found then
    insert into privado.inscricoes_guardadas select * from privado.inscricoes;
    delete from privado.inscricoes where aparelho is not null;
  end if;
  return (select json_build_object('aberto', aberto, 'desde', desde) from privado.teste);
end $$;
revoke execute on function public.teste(text, boolean) from public;
grant execute on function public.teste(text, boolean) to anon;

alter role authenticator set pgrst.db_pre_request = 'public.conferir_entrada';
commit;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
