# Ponte ao Vivo

App para marcar como está a travessia da Ponte da Amizade (Ciudad del Este ↔ Foz do Iguaçu), de carro, moto ou a pé.

É um site estático instalável (PWA), sem dependências nem etapa de build. Para rodar:

```
python3 -m http.server 8000
```

e abra http://localhost:8000.

## Situação atual

O app aponta para o projeto Supabase `ponte-ao-vivo`. O rodapé mostra "Ao vivo" quando o servidor responde e "Sem conexão" quando não responde. Sem servidor configurado, as marcações ficam só no aparelho e o rodapé mostra "Testar".

Para montar em outro servidor: aplique os arquivos `servidor/*.sql`, na ordem dos números, num projeto Supabase e troque `SERVIDOR` (endereço e chave pública) no início de `app.js`.

## Arquivos

- `index.html`: tela e ícones
- `estilo.css`: aparência
- `app.js`: marcações, pessoas no app, desfazer, travessias e horários
- `recados.html`: lista dos feedbacks recebidos; só abre com o link que traz a senha
- `sw.js` e `manifest.webmanifest`: instalação e uso sem internet
- `servidor/`: banco das marcações compartilhadas (Supabase)
