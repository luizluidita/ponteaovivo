# Ponte ao Vivo

App para marcar como está a travessia da Ponte da Amizade (Ciudad del Este ↔ Foz do Iguaçu), de carro, moto ou a pé.

É um site estático instalável (PWA), sem dependências nem etapa de build. Para rodar:

```
python3 -m http.server 8000
```

e abra http://localhost:8000.

## Situação atual

Sem servidor configurado, as marcações ficam só no aparelho e o rodapé mostra "Testar".

Para compartilhar entre todos: aplique `servidor/001_marcacoes.sql` num projeto Supabase e preencha `SERVIDOR` (endereço e chave pública) no início de `app.js`. O rodapé passa a mostrar "Ao vivo".

## Arquivos

- `index.html`: tela e ícones
- `estilo.css`: aparência
- `app.js`: marcações, desfazer, travessias e horários
- `sw.js` e `manifest.webmanifest`: instalação e uso sem internet
- `servidor/`: banco das marcações compartilhadas (Supabase)
