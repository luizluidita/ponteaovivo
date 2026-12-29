// Quem abre o link antigo (GitHub Pages) chega aqui com o que o app guardava lá: o código do aparelho, as marcações e as opções.
// Vem depois do "#", que o navegador não manda para servidor nenhum. A página que envia está em antigo/index.html.
(() => {
  'use strict';
  const INICIO = '#veio=';
  if (!location.hash.startsWith(INICIO)) return;
  let destino = '';
  try {
    const bytes = Uint8Array.from(atob(location.hash.slice(INICIO.length).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const { guardado = {}, abrir = '', avisos = false, instalado = false } = JSON.parse(new TextDecoder().decode(bytes));
    if (/^[a-z]+(=[a-z/]+)?$/.test(abrir)) destino = '#' + abrir;
    // Quem já usa o endereço novo não perde nada: só entra o que ainda não existe aqui.
    if (!localStorage.getItem('ponte-ao-vivo:v2')) {
      ['v2', 'v1', 'idioma', 'som', 'voz', 'perto', 'v2:feedback'].forEach(c => {
        const chave = 'ponte-ao-vivo:' + c;
        if (typeof guardado[chave] === 'string') localStorage.setItem(chave, guardado[chave]);
      });
      self.chegada = { avisos: avisos === true, instalado: instalado === true };
    }
  } catch { /* link cortado ou sem armazenamento: o app abre como na primeira vez */ }
  history.replaceState(null, '', location.pathname + location.search + destino);
})();
