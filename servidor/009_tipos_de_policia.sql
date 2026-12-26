-- Tipos do alerta de polícia: além de 'sim' (sem tipo), aceita prf, receita e transito.
-- Só amplia o que a tabela aceita: não apaga nem muda nenhuma marcação, e o app antigo continua funcionando. Pode rodar mais de uma vez.
begin;
alter table privado.votos drop constraint if exists votos_check;
alter table privado.votos
  add constraint votos_check check ((tipo = 'pedido') = (k like '%/pedido') and case tipo
    when 'cor' then valor is not null and valor in ('verde', 'amarelo', 'vermelho')
    when 'fila' then valor is null or valor in ('30m', '1h', '2h', '3h+')
    when 'policia' then valor is null or valor in ('sim', 'prf', 'receita', 'transito')
    when 'pedido' then valor is not null and valor = 'sim'
    else false end);
commit;
