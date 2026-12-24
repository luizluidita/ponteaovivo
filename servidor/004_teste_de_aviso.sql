-- "Mandar um aviso de teste": a própria pessoa confere se a notificação chega com o app fechado.
alter table privado.inscricoes
  add column testar boolean not null default false,
  add column testado timestamptz;

create function public.testar_aviso(p_aparelho uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update privado.inscricoes set testar = true, testado = now()
  where aparelho = p_aparelho and (testado is null or testado < now() - interval '15 seconds');
  if not found then return false; end if; -- sem inscrição ou pediu agora há pouco
  perform privado.chamar_avisar();
  return true;
end $$;
revoke execute on function public.testar_aviso(uuid) from public, authenticated;
grant execute on function public.testar_aviso(uuid) to anon;

-- Só os testes; a função "avisar" espera alguns segundos antes de mandar, para dar tempo de fechar o app.
create function public.testes_pendentes()
returns json language sql security definer set search_path = '' as $$
  with marcadas as (
    update privado.inscricoes set testar = false where testar returning endpoint, p256dh, auth
  )
  select coalesce(json_agg(json_build_object('tipo', 'teste', 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::json) from marcadas;
$$;
revoke execute on function public.testes_pendentes() from public, anon, authenticated;
grant execute on function public.testes_pendentes() to service_role;
