# Ponte ao Vivo

App para marcar como está a travessia da Ponte da Amizade (Ciudad del Este ↔ Foz do Iguaçu), de carro, moto ou a pé.

É um site estático instalável (PWA), sem dependências nem etapa de build. Para rodar:

```
python3 -m http.server 8000
```

e abra http://localhost:8000.

## Situação atual

As marcações ficam só no aparelho de quem marcou, e a tela avisa "Simulação". Compartilhar entre pessoas depende de um servidor, que ainda não existe.

## Arquivos

- `index.html`: tela e ícones
- `estilo.css`: aparência
- `app.js`: marcações, desfazer, travessias e horários
- `sw.js` e `manifest.webmanifest`: instalação e uso sem internet
