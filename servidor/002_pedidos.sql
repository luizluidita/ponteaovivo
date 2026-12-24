-- Pedido de atualização ("levantar a mão"): um por aparelho em cada sentido e modo, com k = "foz/carro/pedido".
-- Usa a mesma tabela e as mesmas funções; só amplia o que elas aceitam. A versão anterior do app continua funcionando.
begin;
alter table privado.votos drop constraint votos_k_check, drop constraint votos_check;
alter table privado.votos
  add constraint votos_k_check check (k ~ '^(foz|cde)/(carro/(esquerda|direita|ponte|acesso|pedido)|moto/(faixa|ponte|acesso|pedido)|pe/(passarela|ponte|acesso|pedido))$'),
  add constraint votos_check check ((tipo = 'pedido') = (k like '%/pedido') and case tipo
    when 'cor' then valor is not null and valor in ('verde', 'amarelo', 'vermelho')
    when 'fila' then valor is null or valor in ('30m', '1h', '2h', '3h+')
    when 'policia' then valor is null or valor = 'sim'
    when 'pedido' then valor is not null and valor = 'sim'
    else false end);
commit;
