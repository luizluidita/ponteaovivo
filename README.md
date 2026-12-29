# Ponte ao Vivo

App para marcar como está a travessia da Ponte da Amizade (Ciudad del Este ↔ Foz do Iguaçu), de carro, moto ou a pé.

É um site estático instalável (PWA), sem dependências nem etapa de build. Para rodar:

```
python3 -m http.server 8000 -d site
```

e abra http://localhost:8000.

## Situação atual

O app aponta para o projeto Supabase `ponte-ao-vivo`. O rodapé mostra "Ao vivo" quando o servidor responde e "Sem conexão" quando não responde. Sem servidor configurado, as marcações ficam só no aparelho e o rodapé mostra "Testar".

Para montar em outro servidor: aplique os arquivos `servidor/*.sql`, na ordem dos números, num projeto Supabase e troque `SERVIDOR` (endereço e chave pública) no início de `app.js`.

## Onde fica no ar

Cloudflare Pages publica só a pasta `site/` (ver `wrangler.toml`). `antigo/` é o site que fica no endereço antigo e leva as pessoas para o novo.

## Arquivos

Em `site/`:

- `index.html`: tela e ícones
- `estilo.css`: aparência
- `app.js`: marcações, pessoas no app, desfazer, travessias e horários
- `chegada.js`: recebe o que o app guardava no endereço antigo
- `recados.html`: painel de quem cuida do app, só com o link que traz a senha: encerra e reabre o teste beta (`servidor/012`) mostra quantos abriram, marcaram e instalaram por dia (`servidor/013`) e lista os feedbacks
- `sw.js` e `manifest.webmanifest`: instalação e uso sem internet

Fora do site:

- `servidor/`: banco das marcações compartilhadas (Supabase)
