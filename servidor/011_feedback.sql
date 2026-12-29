-- Feedback enviado pelo menu do app. Ninguém lê pelo app: só abre a lista quem tem o link com a senha (recados.html).
-- Aqui fica só o resumo (sha256) da senha, que não permite descobrir a senha. Pode rodar mais de uma vez.
begin;

create table if not exists privado.feedback (
  id uuid primary key, -- sorteado no celular: repetir o envio não duplica
  aparelho uuid not null, -- só para limitar a quantidade; nunca é devolvido
  texto text not null check (char_length(texto) between 1 and 1000),
  tela text check (char_length(tela) <= 40),
  celular text check (char_length(celular) <= 300),
  t timestamptz not null default now()
);
create index if not exists feedback_t on privado.feedback (t);
alter table privado.feedback enable row level security;

create or replace function public.enviar_feedback(p_aparelho uuid, p_id uuid, p_texto text, p_tela text default null, p_celular text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_aparelho is null then raise exception 'aparelho obrigatório'; end if;
  if exists (select 1 from privado.feedback where id = p_id) then return; end if;
  if (select count(*) from privado.feedback where aparelho = p_aparelho and t > now() - interval '1 hour') >= 10
    or (select count(*) from privado.feedback where t > now() - interval '1 hour') >= 300 then
    raise exception 'muitos recados agora' using errcode = 'PT429';
  end if;
  insert into privado.feedback (id, aparelho, texto, tela, celular)
  values (p_id, p_aparelho, btrim(p_texto), left(p_tela, 40), left(p_celular, 300))
  on conflict (id) do nothing;
end $$;

create or replace function public.ler_feedback(p_senha text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if encode(sha256(convert_to(coalesce(p_senha, ''), 'UTF8')), 'hex') <> '8cbd4208e4bd268f9d52e8687aa63c7926c62252a599ac2ae7c7315fabca3957' then
    raise exception 'senha errada' using errcode = 'PT403';
  end if;
  return (select coalesce(json_agg(json_build_object('id', id, 'texto', texto, 'tela', tela, 'celular', celular, 't', t) order by t desc), '[]'::json)
    from (select * from privado.feedback order by t desc limit 500) x);
end $$;

revoke execute on function public.enviar_feedback(uuid, uuid, text, text, text), public.ler_feedback(text) from public;
grant execute on function public.enviar_feedback(uuid, uuid, text, text, text), public.ler_feedback(text) to anon;
commit;
