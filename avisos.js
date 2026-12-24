// Lista dos avisos recebidos. Usada pela página e pelo sw.js, que não têm acesso ao mesmo localStorage: por isso fica no cache.
self.listaAvisos = (() => {
  'use strict';
  const LUGAR = 'avisos-ponte'; // fora do prefixo que o sw.js limpa a cada versão
  const ENDERECO = new URL('avisos.json', self.registration?.scope || location.href).href;
  const MINUTO = 60000;
  const GUARDA = 7 * 24 * 60 * MINUTO;

  async function ler() {
    try {
      const r = await (await caches.open(LUGAR)).match(ENDERECO);
      const { itens = [], limpo = 0 } = r ? await r.json() : {};
      return { itens: itens.filter(a => Date.now() - a.t < GUARDA), limpo };
    } catch { return { itens: [], limpo: 0 }; }
  }
  // Uma mudança de cada vez: a página e o sw.js podem gravar juntos.
  const travar = fazer => (self.navigator.locks ? navigator.locks.request(LUGAR, fazer) : fazer());
  const mudar = fazer => travar(async () => {
    const lista = await ler();
    if (fazer(lista) === false) return;
    try { await (await caches.open(LUGAR)).put(ENDERECO, new Response(JSON.stringify(lista))); } catch { /* sem espaço: segue sem histórico */ }
  });

  // O mesmo aviso pode chegar pela notificação e pelo app aberto: entra uma vez só.
  const juntar = novo => mudar(lista => {
    const a = { t: Date.now(), lido: false, ...novo };
    if (a.t <= lista.limpo) return false;
    const prazo = (a.tipo === 'pedido' ? 20 : 5) * MINUTO;
    const igual = lista.itens.find(x => x.tipo === a.tipo && x.tela === a.tela && (a.tipo !== 'transito' || x.titulo === a.titulo) && Math.abs(x.t - a.t) < prazo);
    if (igual && a.tipo !== 'teste') { igual.titulo = a.titulo; return true; }
    lista.itens = [a, ...lista.itens].sort((x, y) => y.t - x.t).slice(0, 50);
    return true;
  });
  const marcarLidos = () => mudar(lista => { lista.itens.forEach(a => { a.lido = true; }); });
  const limpar = () => mudar(lista => { lista.itens = []; lista.limpo = Date.now(); });
  return { ler, juntar, marcarLidos, limpar };
})();
