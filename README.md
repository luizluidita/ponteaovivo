# Ponte ao Vivo

App para marcar como está a travessia da Ponte da Amizade (Ciudad del Este ↔ Foz do Iguaçu), de carro, moto ou a pé.

É um site estático instalável (PWA), sem dependências nem etapa de build. Para rodar:

```
python3 -m http.server 8000
```

e abra http://localhost:8000.

## Situação atual

As marcações ficam só no aparelho de quem marcou. Compartilhar entre pessoas depende de um servidor, que ainda não existe.

Regras de validade (em teste, constantes `FORTE` e `VALE` em `app.js`):

- até 20 minutos a cor fica forte e vale a maioria; no empate, a marcação mais recente;
- de 20 minutos a 1 hora a cor fica fraca e vale a última marcação;
- depois de 1 hora a luz volta a cinza, e o cartão mostra o último relato;
- cada aparelho tem um voto por luz.

O botão "Testar" no rodapé adianta o relógio e inventa outras pessoas. É só para validação: tirar antes de juntar ao `main`.

## Arquivos

- `index.html`: tela e ícones
- `estilo.css`: aparência
- `app.js`: marcações, desfazer, travessias e horários
- `sw.js` e `manifest.webmanifest`: instalação e uso sem internet
