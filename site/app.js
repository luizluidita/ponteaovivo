(() => {
  'use strict';

  const CHAVE = 'ponte-ao-vivo:v2';
  const CHAVE_ANTIGA = 'ponte-ao-vivo:v1';
  // Endereço e chave pública do servidor (Supabase). Vazio: o app fica no modo de teste, só neste aparelho.
  const SERVIDOR = { url: 'https://sdjjupwlfqnlctnstxxl.supabase.co', chave: 'sb_publishable_xyob7JPrTQSs-BXD7vgz_A_Ta94QA4q' };
  const COMPARTILHA = Boolean(SERVIDOR.url);
  const MINUTO = 60000;
  const FORTE = 20 * MINUTO; // até aqui a cor fica forte
  const VALE = 60 * MINUTO;  // depois disso a marcação deixa de valer
  const VALE_PEDIDO = 20 * MINUTO; // a mão levantada baixa sozinha depois disso
  const CORES = ['verde', 'amarelo', 'vermelho'];
  const SIGNIFICADO = { nada: 'Sem relato', verde: 'Fluindo', amarelo: 'Lento', vermelho: 'Parado' };
  const MODOS = { carro: 'Carro', moto: 'Moto', pe: 'A pé' };
  const FILAS = [['30 min', '30m'], ['1 hora', '1h'], ['2 horas', '2h'], ['3 horas ou mais', '3h+']];
  // Tipos do alerta de polícia; o ícone de cada um é i-<tipo>, no index.html. Escolher é opcional: sem tipo, o valor é só 'sim'. Tipo novo precisa entrar também na tabela (servidor/009).
  const POLICIAS = { prf: 'PRF', receita: 'Receita', transito: 'Contran' };
  const MAX_DESFAZER = 30;
  const LIMITE_CRONOMETRO = 6 * 3600000; // acima disso, a pessoa esqueceu de finalizar
  const CAMERAS = [
    ['https://foz.portaldacidade.com/cameras-ao-vivo', 'Portal da Cidade (Foz)'],
    ['https://montecarlogroup.com.py/camaras/pt/', 'Montecarlo Group (CDE)'],
  ];

  // A posição de cada ponto no mapa está no CSS (data-ponto).
  // Em cima da ponte valem as faixas; 'acesso' é a fila antes de subir (o código ficou o antigo, por causa do servidor).
  const ENTRADA = { id: 'acesso', nome: 'Entrada da ponte' };
  const PONTOS = {
    carro: [{ id: 'esquerda', nome: 'Esquerda' }, { id: 'direita', nome: 'Direita' }, ENTRADA],
    moto: [{ id: 'faixa', nome: 'Motos' }, ENTRADA],
    pe: [{ id: 'passarela', nome: 'Passarela' }, ENTRADA],
  };
  // O ponto 'ponte' saiu porque repetia as faixas. Quem ainda está com o app antigo marca nele: vale para as faixas daquele modo.
  const PONTE_ANTIGA = { id: 'ponte', nome: 'Ponte' };
  const faixasDe = modo => PONTOS[modo].filter(p => p !== ENTRADA).map(p => p.id);
  const CIDADES = { foz: ['b-br', 'Foz do Iguaçu'], cde: ['b-py', 'Ciudad del Este'] };

  // Os textos daqui para baixo são em português; el(), rotulo() e escrever() mostram no idioma escolhido.
  const { tr } = idioma;
  idioma.traduzirPagina();
  idioma.guardar();
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...filhos) => {
    const e = Object.assign(document.createElement(tag), props);
    if (props.textContent !== undefined) e.textContent = tr(props.textContent);
    e.append(...filhos.map(tr));
    return e;
  };
  const rotulo = (e, texto) => e.setAttribute('aria-label', tr(texto));
  const escrever = (e, texto) => { e.textContent = tr(texto); };
  const icone = (nome, classe) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + nome);
    if (classe) s.setAttribute('class', classe);
    s.append(u);
    return s;
  };
  const iconePolicia = (tipo, classe) => icone(POLICIAS[tipo] ? `i-${tipo}` : 'i-sirene', classe);
  const bola = cor => {
    const s = icone('i-' + cor, 'bola');
    s.style.background = `var(--${cor})`;
    return s;
  };
  const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const duracao = ms => {
    const min = Math.max(1, Math.round(ms / 60000));
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
  };
  const nomeSentido = s => (s === 'foz' ? 'CDE → Foz' : 'Foz → CDE');

  /* ---------- Estado ---------- */

  // votos: { k: "sentido/modo/ponto", tipo: 'cor' | 'fila' | 'policia' | 'pedido', valor, quem, t }
  let dados = { votos: [], travessias: [], emCurso: null };
  let vista = { sentido: 'foz', modo: 'carro' };
  let desfeitos = [];
  let adianto = 0; // só no modo de teste: quanto o relógio foi adiantado
  const agora = () => Date.now() + adianto;
  let aparelho = null;  // código sorteado, só para o servidor saber o que é do mesmo celular
  let enviados = {};    // o que o servidor já tem deste aparelho: "k|tipo" -> [valor, t]
  const meus = () => dados.votos.filter(v => v.quem === 'eu');

  function carregar() {
    const novo = JSON.parse(localStorage.getItem(CHAVE));
    if (novo) return novo;
    const antigo = JSON.parse(localStorage.getItem(CHAVE_ANTIGA));
    if (!antigo?.dados) return null;
    const { marcas = {}, ...resto } = antigo.dados;
    const votos = Object.entries(marcas).flatMap(([k, m]) => [['cor', m.cor === 'nada' ? null : m.cor], ['fila', m.fila], ['policia', m.policia]]
      .filter(([, valor]) => valor).map(([tipo, valor]) => ({ k, tipo, valor, quem: 'eu', t: m.quando })));
    return { dados: { ...resto, votos }, vista: antigo.vista };
  }
  try {
    const salvo = carregar();
    if (salvo?.dados) {
      dados = { ...dados, ...salvo.dados };
      // O relógio do celular estava adiantado e foi corrigido: a marcação continua valendo, a partir de agora.
      if (COMPARTILHA) dados.votos.forEach(v => { v.t = Math.min(v.t, Date.now()); });
      // Fora votos de mais de um dia e os feitos com o relógio de teste adiantado.
      dados.votos = dados.votos.filter(v => v.t <= Date.now() && Date.now() - v.t < 24 * VALE);
      aparelho = salvo.aparelho || null;
      enviados = salvo.enviados || {};
      if (COMPARTILHA) dados.votos = meus(); // tira as pessoas inventadas do modo de teste
      if (PONTOS[salvo.vista?.modo]) vista.modo = salvo.vista.modo;
      if (salvo.vista?.sentido === 'cde') vista.sentido = 'cde';
    }
  } catch { /* sem armazenamento: o app funciona só nesta visita */ }
  const sortearCodigo = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); // navegadores antigos
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return [...b].map(n => n.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  };

  let gravado = null; // o último texto que esta página gravou ou leu
  try { gravado = localStorage.getItem(CHAVE); } catch { /* idem */ }
  const salvar = () => {
    // As marcações dos outros vêm sempre do servidor; guardá-las aqui só mostraria dados velhos.
    const guardar = COMPARTILHA ? { ...dados, votos: meus() } : dados;
    try {
      const texto = JSON.stringify({ dados: guardar, vista, aparelho, enviados });
      localStorage.setItem(CHAVE, texto);
      gravado = texto;
    } catch { /* idem */ }
  };
  // Grava o código já na primeira visita: outra aba aberta em seguida precisa usar o mesmo.
  if (!aparelho) { aparelho = sortearCodigo(); salvar(); }

  // O app instalado e uma aba do navegador usam o mesmo armazenamento: fica com o que a outra página gravou.
  function reler() {
    try {
      const texto = localStorage.getItem(CHAVE);
      if (!texto || texto === gravado) return;
      const novo = JSON.parse(texto);
      gravado = texto;
      dados = { ...dados, ...novo.dados, votos: COMPARTILHA ? [...novo.dados.votos, ...dados.votos.filter(v => v.quem !== 'eu')] : novo.dados.votos };
      aparelho = novo.aparelho;
      enviados = novo.enviados;
      desfeitos = []; // desfazer traria de volta o estado antigo desta página
      verificarAlertas(false);
      desenhar();
    } catch { /* idem */ }
  }
  const pontos = () => PONTOS[vista.modo];
  const chave = (id, v = vista) => `${v.sentido}/${v.modo}/${id}`;

  const idade = t => {
    const min = Math.floor((agora() - t) / MINUTO);
    return min < 1 ? 'agora' : `há ${min} min`;
  };
  const quando = t => (dia(t) === dia(agora()) ? `às ${hora(t)}` : `em ${dia(t)}, às ${hora(t)}`);
  const pessoas = n => (n === 1 ? '1 pessoa' : `${n} pessoas`);

  // Uma pessoa tem um voto por luz: marcar de novo troca o voto anterior.
  function votar(id, tipo, valor, quem = 'eu', t = agora()) {
    const k = chave(id);
    dados.votos = dados.votos.filter(v => !(v.k === k && v.tipo === tipo && v.quem === quem));
    dados.votos.push({ k, tipo, valor, quem, t });
  }
  // Onde estão as marcações de uma luz: nela e, nas faixas, também no ponto antigo.
  const chavesDe = (id, onde = vista) => [id, ...(faixasDe(onde.modo).includes(id) ? [PONTE_ANTIGA.id] : [])].map(i => chave(i, onde));
  const doTipo = (id, tipo, onde) => {
    const chaves = chavesDe(id, onde);
    const lista = dados.votos.filter(v => chaves.includes(v.k) && v.tipo === tipo && v.t <= agora()).sort((a, b) => b.t - a.t);
    const meu = lista.find(v => v.quem === 'eu'); // um voto só por luz: o meu mais novo
    return lista.filter(v => v.quem !== 'eu' || v === meu);
  };

  // Polícia num ponto: quem confirma (dentro) e quem já disse que ela saiu (fora). Com uma confirmação só, um "saiu" basta;
  // com mais, são precisos dois, sem ninguém confirmar no meio. Quando acaba, a contagem recomeça do zero.
  const SAIDAS = 2;
  function policiaEm(id, onde) {
    let dentro = [];
    let fora = [];
    doTipo(id, 'policia', onde).filter(v => agora() - v.t < VALE).reverse().forEach(v => {
      if (v.valor) { dentro.push(v); fora = []; } else if (dentro.length) fora.push(v);
      if (fora.length >= Math.min(SAIDAS, dentro.length)) { dentro = []; fora = []; }
    });
    const meu = lista => lista.some(v => v.quem === 'eu');
    // Os tipos ditos por quem confirma, do mais citado ao menos; no empate, o mais recente primeiro.
    const tipos = Object.keys(POLICIAS).map(tipo => [tipo, dentro.filter(v => v.valor === tipo)]).filter(([, l]) => l.length)
      .map(([tipo, l]) => ({ tipo, nome: POLICIAS[tipo], n: l.length, t: l.at(-1).t })).sort((a, b) => b.n - a.n || b.t - a.t);
    return { tipos, n: dentro.length, faltam: dentro.length ? Math.min(SAIDAS, dentro.length) - fora.length : 0, minha: meu(dentro), disseQueSaiu: meu(fora) };
  }

  // A fila nunca contradiz a luz: parado mostra qualquer uma, lento só a de 30 min, fluindo ou sem relato nenhuma.
  const filaCombina = (cor, fila) => cor === 'vermelho' || (cor === 'amarelo' && fila === '30m');
  // Vale a mais nova que combina; "tirar a fila" (sem valor), se veio depois, vence.
  const filaVisivel = (id, onde) => {
    const { cor } = situacao(id, onde);
    const v = doTipo(id, 'fila', onde).find(f => !f.valor || filaCombina(cor, f.valor));
    return v?.valor && filaCombina(cor, v.valor) && agora() - v.t < VALE ? v : null;
  };

  // Maioria das RECENTES marcações mais novas dos últimos 20 min (no empate, a mais recente), para a luz virar logo quando o trânsito muda.
  // O número ao lado da luz conta todas as dos 20 min com aquela cor. Sem ninguém nesse prazo, vale a última da hora.
  const RECENTES = 5;
  function situacao(id, onde) {
    const todos = doTipo(id, 'cor', onde);
    const ultimo = todos[0] || null;
    const vivos = todos.filter(v => agora() - v.t < VALE);
    if (!vivos.length) return { fase: 'nada', cor: 'nada', ultimo, contagem: [] };
    const fortes = vivos.filter(v => agora() - v.t <= FORTE);
    const contar = lista => CORES.map(cor => {
      const l = lista.filter(v => v.valor === cor);
      return { cor, n: l.length, t: l[0]?.t ?? -Infinity };
    }).filter(c => c.n).sort((a, b) => b.n - a.n || b.t - a.t);
    if (!fortes.length) {
      const c = contar(vivos).find(x => x.cor === ultimo.valor);
      return { fase: 'fraca', cor: c.cor, n: c.n, t: c.t, ultimo, contagem: [c] };
    }
    const lider = contar(fortes.slice(0, RECENTES))[0].cor;
    const contagem = contar(fortes).sort((a, b) => (b.cor === lider) - (a.cor === lider));
    const [c, outra] = contagem;
    const total = fortes.length;
    return { fase: 'forte', cor: c.cor, n: c.n, t: c.t, ultimo, contagem, outra: outra && outra.n / total >= 1 / 3 ? outra.cor : null };
  }

  /* O que aconteceu antes: as marcações das últimas horas, uma por mudança. É passado e nunca muda a cor das luzes. */
  const HORAS_HISTORICO = 6;
  const JUNTAS = 10 * MINUTO; // marcações feitas até este tempo da primeira contam como o mesmo momento
  let historico = null;       // [{ k, tipo, valor, t }]; null: ainda não chegou
  let historicoFalhou = false;

  // Do mais antigo ao mais novo: { pontos: { id: { cor, fila, policia } }, t }. Vale a última marcação de cada ponto no momento.
  function momentos(onde = vista) {
    const lista = [];
    const teve = new Set(); // pontos com polícia marcada antes: só neles "sem polícia" é notícia
    (historico || []).filter(v => v.k.startsWith(chave('', onde)) && agora() - v.t < HORAS_HISTORICO * VALE).sort((a, b) => a.t - b.t).forEach(v => {
      const id = v.k.split('/')[2];
      if (v.tipo === 'policia') {
        if (!v.valor && !teve.has(id)) return;
        if (v.valor) teve.add(id); else teve.delete(id);
      }
      if (!lista.length || v.t - lista.at(-1).inicio > JUNTAS) lista.push({ inicio: v.t, pontos: {} });
      const ponto = lista.at(-1).pontos[id] ||= {};
      ponto[v.tipo] = { valor: v.valor, t: v.t };
      if (v.tipo === 'cor' && v.valor === 'verde') delete ponto.fila;
    });
    // No momento que ainda corre, vale o que a luz mostra: uma opinião diferente, por último, não muda a história.
    const corrente = lista.at(-1);
    if (corrente && agora() - corrente.inicio <= JUNTAS) Object.entries(corrente.pontos).forEach(([id, ponto]) => {
      const s = situacao(id, onde);
      if (!ponto.cor || s.fase !== 'forte') return;
      ponto.cor = { ...ponto.cor, valor: s.cor };
      const fila = filaVisivel(id, onde);
      if (fila) ponto.fila = { valor: fila.valor, t: fila.t }; else delete ponto.fila;
    });
    lista.forEach(m => Object.values(m.pontos).forEach(p => { if (p.cor && p.fila && !filaCombina(p.cor.valor, p.fila.valor)) delete p.fila; }));
    return lista;
  }
  // A história em poucos passos: o ponto mais travado de cada momento, juntando os seguidos de mesma cor.
  function passos() {
    const lista = [];
    momentos().forEach(m => {
      const cores = Object.values(m.pontos).flatMap(p => p.cor || []);
      if (!cores.length) return;
      const cor = CORES[Math.max(...cores.map(c => CORES.indexOf(c.valor)))];
      const t = Math.max(...cores.filter(c => c.valor === cor).map(c => c.t));
      if (lista.at(-1)?.cor === cor) lista.at(-1).t = t; else lista.push({ cor, t });
    });
    return lista;
  }

  /* Pedidos de atualização: uma mão levantada por aparelho em cada sentido e modo (k = "sentido/modo/pedido").
     valor: 'cor:direita' quer saber do trânsito naquele ponto e 'policia:direita', se a fiscalização segura a fila ali; 'sim' é o pedido geral, dos apps antigos.
     A mão baixa quando alguém marca aquilo naquele ponto (no geral, o trânsito de qualquer luz da tela), ou depois de VALE_PEDIDO. */
  const alvoDe = pedido => {
    const [tipo, ponto] = String(pedido.valor).split(':');
    const p = [...Object.values(PONTOS).flat(), PONTE_ANTIGA].find(x => x.id === ponto);
    return p && ['cor', 'policia'].includes(tipo) ? { tipo, p } : null;
  };
  const respostaA = pedido => {
    const tela = pedido.k.slice(0, -'pedido'.length);
    const alvo = alvoDe(pedido);
    return dados.votos.filter(v => v.tipo === (alvo?.tipo || 'cor') && (alvo ? v.k === tela + alvo.p.id : v.k.startsWith(tela)) && v.t > pedido.t && v.t <= agora()).sort((a, b) => b.t - a.t)[0];
  };
  const pedidos = (onde = vista) => doTipo('pedido', 'pedido', onde).filter(v => v.valor && agora() - v.t < VALE_PEDIDO && !respostaA(v));
  const meuPedido = (onde = vista) => pedidos(onde).find(v => v.quem === 'eu');
  const pedidosDosOutros = (onde = vista) => pedidos(onde).filter(v => v.quem !== 'eu'); // o mais novo primeiro
  const TELAS = ['foz', 'cde'].flatMap(sentido => Object.keys(MODOS).map(modo => ({ sentido, modo })));
  const tituloPedido = n => `${pessoas(n)} ${n === 1 ? 'pede' : 'pedem'} atualização`;
  const nomeTela = v => `${nomeSentido(v.sentido)}, ${MODOS[v.modo].toLowerCase()}`;
  // O pedido em uma pergunta: a mesma no cartão, no sino e na notificação (servidor/avisar).
  const pergunta = pedido => {
    const alvo = alvoDe(pedido);
    return !alvo ? tituloPedido(1) : alvo.tipo === 'policia' ? 'Fiscalização segura a fila?' : COMO_ESTA[alvo.p.id];
  };
  const ondeDoPedido = (pedido, onde) => nomeTela(onde) + (alvoDe(pedido)?.tipo === 'policia' ? `, ${LUGAR[alvoDe(pedido).p.id]}` : '');

  // Toda alteração passa por aqui, para que sempre possa ser desfeita. texto: o aviso, ou uma função que o monta já com a mudança feita.
  function alterar(texto, mudar) {
    desfeitos.push({ dados: JSON.stringify(dados), vista: { ...vista } });
    if (desfeitos.length > MAX_DESFAZER) desfeitos.shift();
    mudar();
    salvar();
    desenhar();
    const frase = typeof texto === 'function' ? texto() : texto;
    desfeitos.at(-1).texto = frase; // o cartão da luz mostra de novo ao fechar
    avisar(frase, true);
    tocar('marcar');
    verificarAlertas(false);
    agendarEnvio();
  }
  function desfazer() {
    const anterior = desfeitos.pop();
    if (!anterior) return;
    const outros = dados.votos.filter(v => v.quem !== 'eu');
    dados = JSON.parse(anterior.dados);
    // Desfazer vale só para o que é meu: o que os outros marcaram nesse meio-tempo continua.
    if (COMPARTILHA) dados.votos = [...meus(), ...outros];
    vista = anterior.vista;
    salvar();
    desenhar();
    agendarEnvio();
    tocar('desfazer');
    verificarAlertas(false);
    avisar('Desfeito. Voltou como estava antes', desfeitos.length > 0);
  }

  let relogioAviso;
  const FOLGA_NOVIDADE = 20000;
  let novidadeEm = -Infinity;
  // acao: [nome do botão, o que fazer], no lugar do "Desfazer".
  function avisar(texto, comDesfazer, acao = null, tempo = acao ? 20000 : 7000) {
    escrever($('aviso-texto'), texto);
    $('aviso-acao').hidden = !acao;
    if (acao) {
      escrever($('aviso-acao'), acao[0]);
      $('aviso-acao').onclick = () => { $('aviso').hidden = true; acao[1](); };
    }
    $('desfazer').hidden = !comDesfazer;
    $('aviso').hidden = false;
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => { $('aviso').hidden = true; }, tempo);
  }

  /* ---------- Sons ---------- */

  // Como nos avisadores de radar: bipes curtos e, em seguida, uma voz diz o que aconteceu.
  // Só trânsito parado e polícia têm voz (exemplo); com muita gente marcando, falar tudo cansava.
  // Bipes criados aqui mesmo, sem arquivos: cada nota é [início em s, duração em s, frequência em Hz].
  const SONS = {
    parou: { nome: 'Trânsito parou', notas: [0, .13, .26, .55, .68, .81].map(t => [t, .08, 1760]), exemplo: 'Atenção! Trânsito parado na faixa da direita.' },
    policia: { nome: 'Fiscalização', notas: [[0, .1, 1480], [.12, .1, 1976], [.24, .1, 1480], [.36, .1, 1976]], exemplo: 'Atenção! Fiscalização na entrada da ponte.' },
    fila: { nome: 'Fila', notas: [[0, .09, 1568], [.17, .09, 1568], [.34, .09, 1568]] },
    lento: { nome: 'Trânsito lento', notas: [[0, .12, 1319], [.24, .12, 1319]] },
    liberou: { nome: 'Trânsito liberou', notas: [[0, .09, 1319], [.13, .16, 1976]] },
    resposta: { nome: 'Responderam seu pedido', notas: [[0, .09, 1319], [.12, .09, 1568], [.24, .16, 1976]] },
    pedido: { nome: 'Pedido de atualização', notas: [[0, .12, 988], [.16, .18, 1319]], volume: .7 },
    perto: { nome: 'Perto da ponte', notas: [[0, .1, 1175], [.14, .1, 1175], [.28, .18, 1568]], volume: .7 },
    marcar: { nome: 'Sua marcação', notas: [[0, .05, 1568]], volume: .4 },
    desfazer: { nome: 'Desfazer', notas: [[0, .05, 1319], [.08, .07, 988]], volume: .4 },
  };
  const LUGAR = {
    ponte: 'na ponte', acesso: 'na entrada da ponte', esquerda: 'na faixa da esquerda', direita: 'na faixa da direita',
    faixa: 'na faixa das motos', passarela: 'na passarela',
  };
  const COMO_ESTA = {
    ponte: 'Como está a ponte?', acesso: 'Como está a entrada da ponte?', esquerda: 'Como está a esquerda?', direita: 'Como está a direita?',
    faixa: 'Como está a faixa das motos?', passarela: 'Como está a passarela?',
  };
  const CHAVE_VOZ = 'ponte-ao-vivo:voz';
  let comVoz = true;
  try { comVoz = localStorage.getItem(CHAVE_VOZ) !== 'nao'; } catch { /* começa com voz */ }
  let relogioVoz = null;
  const calar = () => { clearTimeout(relogioVoz); window.speechSynthesis?.cancel(); };

  let falaAtual = null; // guardada para o navegador não descartar a fala antes do fim
  function falar(frase, semEscolher = false) {
    if (!comSom || !comVoz || document.hidden || !window.speechSynthesis) return;
    const fala = new SpeechSynthesisUtterance(tr(frase));
    const es = idioma.atual === 'es';
    fala.lang = es ? 'es-US' : 'pt-BR'; // es-US: o espanhol da América Latina que o Android costuma ter
    const vozes = speechSynthesis.getVoices().filter(v => (es ? /^es/i : /^pt/i).test(v.lang));
    // O celular pode listar uma voz que não está instalada: se ela falhar, tenta uma vez com a voz padrão.
    if (!semEscolher) {
      fala.voice = vozes.find(v => (es ? /^es[-_](PY|AR|419|US|MX)/i : /^pt[-_]BR/i).test(v.lang)) || vozes[0] || null;
      fala.onerror = e => { if (fala === falaAtual && !['canceled', 'interrupted', 'not-allowed'].includes(e.error)) falar(frase, true); };
    }
    fala.rate = 1.05;
    falaAtual = fala;
    speechSynthesis.resume(); // solta a fila de voz que ficou parada
    speechSynthesis.speak(fala);
  }
  const CHAVE_SOM = 'ponte-ao-vivo:som';
  const DESCANSO_ALERTA = MINUTO; // o mesmo alerta, na mesma luz, só toca de novo depois disso
  let comSom = true;
  let audio = null;
  try { comSom = localStorage.getItem(CHAVE_SOM) !== 'nao'; } catch { /* começa com som */ }

  // O navegador só libera som depois de um toque na tela.
  function liberarAudio() {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!comSom || !Contexto) return;
    audio ||= new Contexto();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }
  ['pointerup', 'click', 'keydown'].forEach(e => addEventListener(e, liberarAudio, true));

  function tocar(som, frase) {
    if (!comSom || !audio || document.hidden) return;
    const { notas, volume = 1 } = SONS[som];
    if (frase) {
      calar();
      const [inicio, dura] = notas.at(-1);
      relogioVoz = setTimeout(() => falar(frase), (inicio + dura) * 1000 + 250); // a voz entra depois dos bipes
    }
    const agoraAudio = audio.currentTime + .03;
    notas.forEach(([inicio, dura, freq]) => {
      const t = agoraAudio + inicio;
      [[1, 'sine', .42], [1, 'square', .1]].forEach(([vezes, tipo, forca]) => {
        const nota = audio.createOscillator();
        const ganho = audio.createGain();
        nota.type = tipo;
        nota.frequency.value = freq * vezes;
        ganho.gain.setValueAtTime(0, t);
        ganho.gain.linearRampToValueAtTime(forca * volume, t + .006);
        ganho.gain.setValueAtTime(forca * volume, t + dura * .8);
        ganho.gain.linearRampToValueAtTime(0, t + dura);
        nota.connect(ganho).connect(audio.destination);
        nota.start(t);
        nota.stop(t + dura + .02);
      });
    });
  }

  // Avisa quem está com o app aberto, em qualquer tela, que alguém levantou a mão; e quem pediu, que chegou resposta.
  const avisoDePedido = onde => {
    const [novo, ...resto] = pedidosDosOutros(onde);
    return { tipo: 'pedido', titulo: resto.length ? tituloPedido(resto.length + 1) : pergunta(novo), corpo: resto.length ? nomeTela(onde) : ondeDoPedido(novo, onde), tela: `${onde.sentido}/${onde.modo}` };
  };
  const DESCANSO_PEDIDO = 5 * MINUTO; // novas mãos na mesma tela só aumentam o número, sem tocar de novo
  let pedidosVistos = null;
  function novidadesPedidos(deOutros) {
    const antes = pedidosVistos;
    pedidosVistos = TELAS.map(onde => ({ meu: meuPedido(onde), n: pedidos(onde).length }));
    if (!antes) return [];
    return TELAS.flatMap((onde, i) => {
      const [a, d] = [antes[i], pedidosVistos[i]];
      if (a.meu && !d.meu) {
        const r = respostaA(a.meu);
        if (r && r.quem !== 'eu' && deOutros) {
          const ponto = r.k.split('/')[2];
          const daqui = onde.sentido === vista.sentido && onde.modo === vista.modo;
          const { cor } = situacao(ponto, onde); // a cor da luz: quem respondeu pode discordar da maioria
          const fiscal = r.tipo === 'policia' && policiaEm(ponto, onde).n > 0;
          const trafego = r.tipo === 'policia' ? `${fiscal ? 'Fiscalização segurando a fila' : 'Fiscalização não segura a fila'} ${LUGAR[ponto]}`
            : `Trânsito ${{ verde: 'liberado', amarelo: 'lento', vermelho: 'parado' }[cor]} ${LUGAR[ponto]}`;
          registrar({ tipo: 'resposta', titulo: trafego, corpo: `Responderam seu pedido: ${nomeTela(onde)}`, tela: `${onde.sentido}/${onde.modo}` });
          return [{ som: 'resposta', daqui, ponto, sobre: r.tipo, fala: (r.tipo === 'policia' ? fiscal : cor === 'vermelho') && trafego, texto: `Responderam seu pedido${daqui ? '' : ` (${nomeTela(onde)})`}. ${trafego}` }];
        }
        if (!r && agora() - a.meu.t >= VALE_PEDIDO) {
          avisar('Ninguém respondeu seu pedido. Se quiser, peça de novo.', false);
          registrar({ tipo: 'semresposta', titulo: 'Ninguém respondeu seu pedido', corpo: nomeTela(onde), tela: `${onde.sentido}/${onde.modo}` });
        }
        return [];
      }
      const id = `pedido|${chave('', onde)}`;
      if (!deOutros || a.n || !d.n || d.meu || Date.now() - (ultimoAlerta[id] || -Infinity) < DESCANSO_PEDIDO) return [];
      ultimoAlerta[id] = Date.now();
      registrar(avisoDePedido(onde));
      // Na tela aberta, o botão Responder já mostra: só toca.
      return [{ som: 'pedido', texto: onde.sentido === vista.sentido && onde.modo === vista.modo ? '' : nomeTela(onde) }];
    });
  }

  // Compara a tela com a última conferida. Só há alerta quando a mudança veio de outra pessoa.
  let visto = null;
  const ultimoAlerta = {};
  function verificarAlertas(deOutros) {
    const tela = `${vista.sentido}/${vista.modo}`;
    const luzes = Object.fromEntries(pontos().map(p => [p.id, {
      cor: situacao(p.id).cor, fila: filaVisivel(p.id)?.valor, policia: policiaEm(p.id).n > 0, tipoPolicia: policiaEm(p.id).tipos[0]?.nome,
    }]));
    const antes = visto?.tela === tela ? visto.luzes : null;
    visto = { tela, luzes };
    const dosPedidos = novidadesPedidos(deOutros);
    if (!deOutros || (!antes && !dosPedidos.length)) return;

    const ordemFila = v => FILAS.findIndex(f => f[1] === v);
    const novos = !antes ? [] : pontos().flatMap(p => {
      const a = antes[p.id];
      const d = luzes[p.id];
      const lista = [];
      if (d.cor !== a.cor) {
        if (d.cor === 'vermelho') lista.push(['parou', 'Trânsito parado']);
        if (d.cor === 'amarelo') lista.push(['lento', 'Trânsito lento']);
        if (d.cor === 'verde' && a.cor !== 'nada') lista.push(['liberou', 'Trânsito liberado']);
      }
      if (d.policia && !a.policia) lista.push(['policia', 'Fiscalização']);
      if (ordemFila(d.fila) > ordemFila(a.fila)) lista.push(['fila', `Fila de ${FILAS[ordemFila(d.fila)][0].replace('min', 'minutos')}`]);
      return lista.map(([som, texto]) => ({ som, ponto: p.id, texto: `${texto} ${LUGAR[p.id]}${som === 'policia' && d.tipoPolicia ? `: ${d.tipoPolicia}` : ''}`, id: `${chave(p.id)}|${texto}` }));
    }).filter(n => Date.now() - (ultimoAlerta[n.id] || 0) > DESCANSO_ALERTA);
    novos.forEach(n => { ultimoAlerta[n.id] = Date.now(); });
    // A resposta ao meu pedido já diz como está aquele ponto: não repete.
    const respondido = dosPedidos.find(n => n.som === 'resposta' && n.daqui);
    if (respondido) novos.splice(0, novos.length, ...novos.filter(n => n.ponto !== respondido.ponto || !(respondido.sobre === 'policia' ? ['policia'] : ['parou', 'lento', 'liberou']).includes(n.som)));
    novos.forEach(n => registrar({ tipo: 'transito', titulo: n.texto, corpo: nomeTela(vista), tela }));
    novos.push(...dosPedidos);
    if (!novos.length) return;

    // Várias mudanças juntas: um som só, o mais importante (a ordem é a de SONS).
    const ordem = Object.keys(SONS);
    novos.sort((a, b) => ordem.indexOf(a.som) - ordem.indexOf(b.som));
    // Quem pediu vê primeiro que responderam. Se a resposta é de outra tela, o trânsito desta fica só no sino, para não misturar os dois.
    const deFora = novos.some(n => n.som === 'resposta' && !n.daqui);
    const ditos = novos.filter((n, i) => ['policia', 'resposta'].includes(n.som) || (i < 2 && !(deFora && n.ponto)))
      .sort((a, b) => (b.som === 'resposta' && !!b.daqui) - (a.som === 'resposta' && !!a.daqui));
    const frases = [];
    ditos.filter(n => n.som !== 'pedido').forEach(n => {
      const mesmo = n.som === 'fila' && ditos.find(o => o.ponto === n.ponto && ['parou', 'lento', 'resposta'].includes(o.som));
      if (mesmo) mesmo.fila = n.texto.replace(` ${LUGAR[n.ponto]}`, '').toLowerCase(); else frases.push(n);
    });
    const pedindo = ditos.filter(n => n.som === 'pedido' && n.texto).map(n => n.texto);
    const texto = [...frases.map(n => n.texto + (n.fila ? `, ${n.fila}` : '')), ...(pedindo.length ? [`Estão pedindo atualização: ${pedindo.join('; ')}`] : [])].join('. ');
    const falas = ditos.map(n => n.fala || (SONS[n.som].exemplo && n.texto)).filter(Boolean);
    tocar(novos[0].som, falas.length ? `Atenção! ${falas.join('. ')}.` : undefined);
    // Não tira da tela o "Desfazer" de quem acabou de marcar, a não ser para mostrar a resposta que a pessoa pediu.
    // Novidade dos outros é curta e dá uma folga antes da próxima: com muita gente marcando, tapava a linha do histórico sem parar. A luz já mudou no mapa.
    if (!texto) return;
    if (novos.some(n => n.som === 'resposta')) avisar(texto, false);
    else if ($('aviso').hidden && Date.now() - novidadeEm > FOLGA_NOVIDADE) { novidadeEm = Date.now(); avisar(texto, false, null, 4000); }
  }

  function mostrarSom() {
    $('som').replaceChildren(icone(comSom ? 'i-som' : 'i-mudo'));
    $('som').setAttribute('aria-pressed', comSom);
    rotulo($('som'), comSom ? 'Sons ligados. Tocar para silenciar' : 'Sons desligados. Tocar para ligar');
  }
  function trocarSom() {
    comSom = !comSom;
    try { localStorage.setItem(CHAVE_SOM, comSom ? 'sim' : 'nao'); } catch { /* vale só nesta visita */ }
    mostrarSom();
    if (comSom) { liberarAudio(); tocar('marcar'); } else { calar(); audio?.close(); audio = null; }
    avisar(comSom ? 'Sons ligados' : 'Sons desligados', false);
  }

  function folhaSons() {
    abrir('Sons de alerta',
      el('p', { textContent: 'Tocam quando outra pessoa muda algo na tela que você está vendo ou pede atualização, com o app aberto e a tela acesa. A voz fala só de trânsito parado e fiscalização; o resto é bipe.' }),
      escolha([[true, 'Bipes e voz'], [false, 'Só bipes']], comVoz, v => {
        comVoz = v;
        calar();
        try { localStorage.setItem(CHAVE_VOZ, v ? 'sim' : 'nao'); } catch { /* vale só nesta visita */ }
      }),
      el('h3', { textContent: 'Toque para ouvir' }),
      el('div', { className: 'lista' }, ...Object.entries(SONS).map(([id, s]) => botao(s.nome, '', () => {
        if (!comSom) trocarSom();
        tocar(id, s.exemplo);
      }))));
  }

  /* ---------- Servidor ---------- */

  const ESPERA_ENVIO = 5000; // tempo para desfazer antes de os outros verem
  let ligado = null;         // null: ainda não tentou; true ou false: última tentativa
  let enviando = false;
  let envioAtual = null;     // o envio da última sincronização, para não chegar depois de um mais novo
  let jaRecebeu = false;     // a primeira busca que dá certo só mostra a situação, sem alerta
  let ultimaBusca = 0;
  let historicoEm = -Infinity; // última busca do histórico
  let marcasVistas = '';
  let ultimoToque = Date.now();
  let relogioEnvio = null;
  const relogioPendente = () => relogioEnvio !== null;

  /* O teste beta pode ser encerrado (servidor/012): o servidor passa a recusar tudo com 423, e esta tela cobre o app.
     Fica anotado no aparelho para já abrir assim, mesmo sem internet; sai sozinha quando o teste reabre. */
  const ENCERRADO = 423;
  const CHAVE_ENCERRADO = 'ponte-ao-vivo:encerrado';
  // Só existe no celular de quem cuida do app: a página recados.html guarda aqui a senha que passa pela trava. Lida a cada chamada, porque o app pode já estar aberto.
  const lerEntrada = () => { try { return localStorage.getItem('ponte-ao-vivo:entrada'); } catch { return null; } };
  let encerrado = false;
  function mostrarEncerrado(sim) {
    if (sim === encerrado) return;
    encerrado = sim;
    try { if (sim) localStorage.setItem(CHAVE_ENCERRADO, 'sim'); else localStorage.removeItem(CHAVE_ENCERRADO); } catch { /* o servidor diz de novo */ }
    if (sim) {
      $('folha').close();
      window.speechSynthesis?.cancel();
    }
    cobrir(sim);
  }
  function cobrir(sim, previa = false) {
    document.querySelector('.app').inert = sim;
    $('encerrado').hidden = !sim;
    if (!sim) return;
    const outro = idioma.atual === 'es' ? 'pt' : 'es';
    const troca = botao('', '', async () => { await idioma.escolher(outro); location.reload(); });
    troca.textContent = outro === 'es' ? 'Español' : 'Português';
    troca.lang = outro;
    const titulo = el('h2', { textContent: 'O teste beta terminou', tabIndex: -1 });
    $('encerrado').replaceChildren(Object.assign(new Image(96, 96), { src: 'icones/marca.svg', alt: '' }), titulo,
      el('p', { textContent: 'Obrigado por participar!' }),
      el('p', { textContent: 'O Ponte ao Vivo está fechado enquanto corrigimos os erros. Quando ele voltar, é só abrir de novo por aqui.' }),
      previa ? botao('Voltar ao app', 'principal', () => cobrir(false)) : troca);
    titulo.focus();
  }

  async function chamar(funcao, corpo, comAparelho = true) {
    const entrada = lerEntrada();
    const corte = new AbortController();
    const relogio = setTimeout(() => corte.abort(), 15000);
    try {
      const r = await fetch(`${SERVIDOR.url}/rest/v1/rpc/${funcao}`, {
        method: 'POST',
        headers: { apikey: SERVIDOR.chave, 'Content-Type': 'application/json', ...(entrada && { 'x-entrada': entrada }) },
        body: JSON.stringify(comAparelho ? { p_aparelho: aparelho, ...corpo } : corpo),
        signal: corte.signal,
        keepalive: true, // termina o envio mesmo se a pessoa sair do app
      });
      if (r.status === ENCERRADO) mostrarEncerrado(true);
      if (!r.ok) throw Object.assign(new Error(`${funcao}: ${r.status}`), { status: r.status });
      return r.status === 204 ? null : await r.json();
    } finally {
      clearTimeout(relogio);
    }
  }

  function agendarEnvio() {
    if (!COMPARTILHA) return;
    clearTimeout(relogioEnvio);
    relogioEnvio = setTimeout(() => { relogioEnvio = null; sincronizar(); }, ESPERA_ENVIO);
  }

  // Compara o que é meu com o que o servidor já tem e manda só a diferença. Sem internet, fica para a próxima vez.
  async function enviar() {
    const locais = Object.fromEntries(meus().map(v => [`${v.k}|${v.tipo}`, [v.valor || null, v.t]]));
    // Tudo de uma vez: ao sair do app, o celular congela a página e não haveria tempo de esperar um por um.
    await Promise.all([...new Set([...Object.keys(enviados), ...Object.keys(locais)])].map(async id => {
      const [k, tipo] = id.split('|');
      const novo = locais[id];
      if (novo && String(novo) === String(enviados[id])) return;
      if (novo) {
        // A caminho: se a resposta se perder e a pessoa desfizer, ainda é preciso apagar no servidor.
        enviados[id] = null;
        salvar();
        const mandar = valor => chamar('votar', { p_k: k, p_tipo: tipo, p_valor: valor, p_ha: Math.max(0, Math.round((Date.now() - novo[1]) / 1000)) });
        const temTipo = (tipo === 'policia' && Boolean(POLICIAS[novo[0]])) || (tipo === 'pedido' && novo[0] !== 'sim');
        await mandar(tipo === 'policia' && novo[0] && !temTipo ? 'sim' : novo[0])
          .catch(e => { if (e.status === 400 && temTipo) return mandar('sim'); throw e; }) // o servidor ainda não conhece: vai a versão simples, sem o tipo da polícia ou o lugar do pedido
          .catch(e => { if (e.status !== 400) throw e; }); // recusada de vez: não trava as próximas
        enviados[id] = novo;
        presencaEm = -Infinity; // a contagem de quem marcou mudou: busca já na próxima volta
        if (tipo === 'pedido') {
          const [sentido, modo] = k.split('/');
          registrar({ tipo: 'meu', titulo: 'Você pediu atualização', corpo: nomeTela({ sentido, modo }), tela: `${sentido}/${modo}`, t: novo[1], lido: true });
        }
      } else {
        await chamar('apagar', { p_k: k, p_tipo: tipo });
        delete enviados[id];
        presencaEm = -Infinity;
      }
      salvar();
    }));
  }

  // O histórico muda pouco: busca de novo quando alguma marcação mudou ou depois de um minuto.
  async function buscarHistorico() {
    const marcas = dados.votos.map(v => `${v.k}${v.tipo}${v.valor}${v.quem}`).sort().join();
    if (marcas === marcasVistas && Math.abs(Date.now() - historicoEm) < MINUTO) return;
    try {
      const lista = await chamar('historico', {}, false);
      historico = lista.flatMap(v => {
        const [sentido, modo, id] = v.k.split('/');
        const ids = id === PONTE_ANTIGA.id ? faixasDe(modo) : [id];
        return ids.map(i => ({ k: `${sentido}/${modo}/${i}`, tipo: v.tipo, valor: v.valor, t: Date.now() - v.ha * 1000 }));
      });
      historicoFalhou = false;
      marcasVistas = marcas;
      historicoEm = Date.now();
    } catch {
      historicoFalhou = true;
    }
    desenhar();
  }

  /* Quantos celulares estão com o app na tela agora e quantos marcaram algo na última hora, contando com este. Aparece no cartão "Ao vivo". Se falhar, some: melhor nada do que um número velho. */
  const CADA_PRESENCA = 30000;
  let presentes = null; // { agora, marcaram }
  let presencaEm = -Infinity;
  let vezPresenca = 0;
  async function marcarPresenca() {
    if (!COMPARTILHA || document.hidden || encerrado) return;
    const vez = ++vezPresenca;
    presencaEm = Date.now();
    const n = await chamar('presenca', {}).catch(() => null);
    if (vez !== vezPresenca) return; // já houve outra chamada ou a pessoa saiu do app
    presentes = n;
    if (folhaViva === folhaConexaoViva) folhaConexao();
  }
  function sairDaPresenca() {
    if (!COMPARTILHA || encerrado) return;
    vezPresenca++;
    chamar('presenca', { p_saiu: true }).catch(() => {}); // sem internet, deixa de contar sozinho em pouco tempo
  }
  async function sincronizar() {
    if (!COMPARTILHA) return;
    if (enviando) { agendarEnvio(); return; }
    enviando = true;
    ultimaBusca = Date.now();
    try {
      // Encerrado, só pergunta se já reabriu; o que falta mandar fica guardado para a volta.
      envioAtual = encerrado ? Promise.resolve() : enviar();
      const falha = await envioAtual.then(() => null, e => e);
      const lista = await chamar('ler', {}); // mesmo com o envio recusado, continua recebendo o que os outros marcam
      mostrarEncerrado(false);
      if (falha && !falha.status) throw falha;
      if (document.hidden) { enviando = false; return; } // busca de novo ao voltar, para o alerta não se perder
      // Refaz a base com os dados antigos na hora e na tela de agora: só o que chegou é novidade.
      verificarAlertas(false);
      const chegou = Date.now();
      dados.votos = [...meus(), ...lista.map(v => ({ k: v.k, tipo: v.tipo, valor: v.valor, quem: 'outro', t: chegou - v.ha * 1000 }))];
      verificarAlertas(jaRecebeu);
      if (!jaRecebeu) registrarAtivos();
      jaRecebeu = true;
      ligado = true;
      atenderAviso();
      buscarHistorico();
    } catch {
      ligado = false;
      historicoFalhou = true;
    }
    enviando = false;
    desenhar();
  }

  /* ---------- Avisos com o app fechado ---------- */

  const CHAVE_AVISOS = 'ponte-ao-vivo:avisos'; // 'nao' | 'pedidos' | 'respostas'; sem nada, ainda não escolheu
  const CHAVE_CONVITE = 'ponte-ao-vivo:convite-avisos'; // já perguntamos uma vez, depois do primeiro pedido
  let avisos = null;
  try { avisos = localStorage.getItem(CHAVE_AVISOS); } catch { /* sem armazenamento não há como avisar */ }
  const guardarAvisos = v => { avisos = v; localStorage.setItem(CHAVE_AVISOS, v); };
  const PODE_AVISAR = COMPARTILHA && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const avisosLigados = () => PODE_AVISAR && ['pedidos', 'respostas'].includes(avisos) && Notification.permission === 'granted';

  async function inscrever(quais) {
    const registro = await navigator.serviceWorker.ready;
    let inscricao = await registro.pushManager.getSubscription();
    if (!inscricao) {
      const r = await fetch(`${SERVIDOR.url}/functions/v1/avisar`);
      if (!r.ok) throw new Error(`avisar: ${r.status}`);
      const { chave: publica } = await r.json();
      const bytes = Uint8Array.from(atob(publica.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      inscricao = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    }
    const { endpoint, keys } = inscricao.toJSON();
    await chamar('inscrever', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_pedidos: quais === 'pedidos' });
  }

  async function trocarAvisos(quais) {
    const jaLigados = avisosLigados();
    try {
      if (quais === 'nao') {
        await chamar('desinscrever', {});
        await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
      } else {
        // O pedido de permissão vem antes de tudo: o iPhone só aceita logo depois do toque.
        if (await Notification.requestPermission() !== 'granted') {
          folhaAvisos('O celular está bloqueando as notificações do app. Para liberar: segure o ícone do app (ou do Chrome), toque em Informações do app, Notificações, e permita. Depois volte aqui.');
          return;
        }
        await inscrever(quais);
      }
      guardarAvisos(quais);
      folhaAvisos(quais === 'nao' ? 'Notificações desligadas.' : jaLigados ? undefined : 'Pronto! Em alguns segundos chega um aviso, para você ver como é.');
    } catch {
      folhaAvisos('Não deu certo agora. Confira a internet e tente de novo.');
    }
  }

  async function mandarTeste() {
    folhaAvisos('Um momento…');
    try {
      await inscrever(avisos); // se o servidor perdeu a inscrição, refaz
      const foi = await chamar('testar_aviso', {});
      folhaAvisos(foi ? 'Feche o app agora. O aviso de teste chega em uns 10 segundos.' : 'Espere uns segundos e tente de novo. Se não der, desligue e ligue as notificações.');
    } catch {
      folhaAvisos('Não deu certo agora. Confira a internet e tente de novo.');
    }
  }

  // O sino conta os avisos ainda não vistos; a lista guarda os dos últimos 7 dias, só neste aparelho.
  async function atualizarSino() {
    const novos = (await listaAvisos.ler()).itens.filter(a => !a.lido).length;
    $('sino-conta').hidden = !novos;
    $('sino-conta').textContent = novos > 9 ? '9+' : novos;
    rotulo($('sino'), novos ? `Notificações: ${novos} ${novos === 1 ? 'nova' : 'novas'}` : 'Notificações');
    if (folhaViva === folhaAvisosViva && novos) folhaAvisos();
  }
  const registrar = aviso => listaAvisos.juntar(aviso).then(atualizarSino);
  // Pedidos feitos enquanto o app estava fechado também entram na lista.
  const registrarAtivos = () => TELAS.forEach(onde => {
    const lista = pedidos(onde);
    if (lista.length && !meuPedido(onde)) registrar({ ...avisoDePedido(onde), t: lista.at(-1).t });
  });

  const folhaAvisosViva = () => {};
  let vezAvisos = 0;
  async function folhaAvisos(recado) {
    const vez = ++vezAvisos;
    const { itens } = await listaAvisos.ler();
    if (vez !== vezAvisos) return; // já há uma versão mais nova sendo montada
    const ligados = avisosLigados();
    const estado = el('p', { className: 'recado', textContent: recado || (!PODE_AVISAR
      ? 'Este navegador não recebe avisos com o app fechado. No Android, use o Chrome. No iPhone, coloque o app na tela inicial (Compartilhar, "Adicionar à Tela de Início") e abra por lá.'
      : ligados ? (avisos === 'pedidos' ? 'Ligadas: o celular avisa quando alguém pede atualização e quando respondem você, mesmo com o app fechado.'
        : 'Ligadas só para as respostas aos seus pedidos. Para saber também quando alguém pede atualização, escolha "Pedidos e respostas".') : 'Desligadas. Ligue para o celular avisar mesmo com o app fechado.') });
    estado.setAttribute('role', 'status');
    const partes = [estado];
    if (ligados) {
      partes.push(escolha([['pedidos', 'Pedidos e respostas'], ['respostas', 'Só respostas']], avisos, trocarAvisos),
        el('div', { className: 'dupla' }, botao('Mandar um teste', '', mandarTeste), botao('Desligar', '', () => trocarAvisos('nao'))));
    } else if (PODE_AVISAR) partes.push(botao('Ligar notificações', 'cheia principal', () => trocarAvisos('pedidos')));

    if (navigator.geolocation && COMPARTILHA) {
      const b = botao(lembrarPerto ? 'Lembrete perto da ponte: ligado' : 'Ligar lembrete perto da ponte', lembrarPerto ? 'cheia ligado' : 'cheia', trocarPerto);
      b.prepend(icone('i-pino'));
      b.setAttribute('aria-pressed', lembrarPerto);
      partes.push(b, el('p', { className: 'miudo', textContent: 'Funciona com o app aberto. Sua localização não sai do celular.' }));
    }
    partes.push(el('h3', { textContent: 'Últimos avisos' }));
    if (!itens.length) partes.push(el('p', { textContent: 'Nenhum aviso ainda. Aqui ficam os pedidos de atualização, as respostas e as mudanças no trânsito.' }));
    else {
      partes.push(el('ul', { className: 'historico' }, ...itens.map(a => {
        const desenho = icone({ pedido: 'i-mao', meu: 'i-mao', resposta: 'i-gente', transito: 'i-carro', perto: 'i-pino' }[a.tipo] || 'i-sino');
        const quandoFoi = dia(a.t) === dia(Date.now()) ? hora(a.t) : `${dia(a.t)}, ${hora(a.t)}`;
        const texto = el('span', {}, el('b', { textContent: a.titulo }), el('small', { textContent: a.corpo || '' }));
        const linha = a.tela ? el('button', {}, desenho, texto, el('time', { textContent: quandoFoi }))
          : el('div', {}, desenho, texto, el('time', { textContent: quandoFoi }));
        if (a.tela) linha.addEventListener('click', () => (a.tipo === 'perto' ? responderPerto(a.tela) : receberAviso(a.tipo === 'pedido' && Date.now() - a.t < VALE_PEDIDO ? 'pedido' : 'resposta', a.tela)));
        return el('li', { className: a.lido ? '' : 'novo' }, linha);
      })), botao('Limpar lista', 'cheia', async () => { await listaAvisos.limpar(); atualizarSino(); folhaAvisos(); }));
    }
    abrir('Notificações', ...partes);
    folhaViva = folhaAvisosViva;
    await listaAvisos.marcarLidos();
    atualizarSino();
  }

  // Uma vez só, depois do primeiro pedido: é quando a pessoa entende para que serve.
  function convidarAvisos() {
    if (!PODE_AVISAR || avisos || Notification.permission === 'denied') return;
    try {
      if (localStorage.getItem(CHAVE_CONVITE)) return;
      localStorage.setItem(CHAVE_CONVITE, 'sim');
    } catch { return; }
    mudouNoCartao = true; // ao fechar, o "Desfazer" do pedido volta
    abrir('Quer ser avisado?',
      el('p', { textContent: 'Seu pedido foi feito. Ligue as notificações para o celular avisar quando alguém responder, mesmo com o app fechado.' }),
      botao('Ligar notificações', 'cheia principal', () => trocarAvisos('pedidos')),
      botao('Agora não', 'cheia', fechar));
  }

  // Tocou na notificação: abre a tela dela e, se ainda houver pedido, o cartão de resposta.
  let avisoTocado = null;
  function receberAviso(tipo, tela = '') {
    const [sentido, modo] = tela.split('/');
    if (!['pedido', 'resposta'].includes(tipo) || !CIDADES[sentido] || !PONTOS[modo]) return;
    vista = { sentido, modo };
    salvar();
    avisoTocado = tipo;
    fechar();
    desenhar();
    sincronizar();
  }
  // Lembrete de quem estava perto: abre direto as opções, sem esperar o servidor.
  function responderPerto(tela) {
    const [sentido, modo] = tela.split('/');
    if (!CIDADES[sentido] || !PONTOS[modo]) return;
    vista = { sentido, modo };
    salvar();
    desenhar();
    folhaResponder(Date.now(), 0);
  }
  function atenderAviso() {
    const tipo = avisoTocado;
    avisoTocado = null;
    if (tipo !== 'pedido') return;
    if (pedidosDosOutros().length) responderPedido();
    else avisar('Esse pedido já foi respondido ou venceu.', false);
  }

  /* ---------- Lembrete perto da ponte ---------- */

  // A conta é feita aqui no celular; a posição não é guardada nem enviada. Navegador não lê a localização com o app fechado.
  const PONTE = { lat: -25.5094, lon: -54.6008 };
  const PERTO = 1500;               // metros até o meio da ponte: pega os acessos dos dois lados
  const LONGE = 2200;               // só conta uma nova chegada depois de passar daqui
  const SUMIU = 60 * MINUTO;        // ou depois deste tempo sem ser visto perto
  const DESCANSO_PERTO = 30 * MINUTO;
  const CHAVE_PERTO = 'ponte-ao-vivo:perto';
  let lembrarPerto = false;
  let chegada = { dentro: 0, lembrou: 0 }; // última vez visto perto e último lembrete
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PERTO));
    if (p) { lembrarPerto = Boolean(p.ligado); chegada = { ...chegada, ...p.chegada }; }
  } catch { /* começa desligado */ }
  const guardarPerto = () => { try { localStorage.setItem(CHAVE_PERTO, JSON.stringify({ ligado: lembrarPerto, chegada })); } catch { /* vale só nesta visita */ } };

  function ondeEstou({ coords }) {
    const rad = Math.PI / 180;
    const leste = (coords.longitude - PONTE.lon) * rad * Math.cos(PONTE.lat * rad) * 6371000;
    const norte = (coords.latitude - PONTE.lat) * rad * 6371000;
    return { metros: Math.hypot(leste, norte), leste, erro: coords.accuracy };
  }
  const localizar = precisa => new Promise((z, erro) => { navigator.geolocation.getCurrentPosition(z, erro, { enableHighAccuracy: precisa, timeout: 20000, maximumAge: 30000 }); });

  let localizando = false;
  async function conferirPerto() {
    if (!lembrarPerto || localizando || document.hidden || encerrado) return;
    localizando = true;
    try {
      let aqui = ondeEstou(await localizar(false));
      if (aqui.erro > 500 && aqui.metros - aqui.erro < PERTO) aqui = ondeEstou(await localizar(true)); // posição vaga: usa o GPS
      if (aqui.erro > 1000 || !lembrarPerto) return;
      const t = Date.now();
      if (aqui.metros > PERTO) {
        if (aqui.metros > LONGE && chegada.dentro) { chegada.dentro = 0; guardarPerto(); }
        return;
      }
      const chegou = t - chegada.dentro > SUMIU;
      chegada.dentro = t;
      const marcouAgora = meus().some(v => v.tipo === 'cor' && t - v.t < FORTE);
      if (chegou && !marcouAgora && t - chegada.lembrou > DESCANSO_PERTO) { chegada.lembrou = t; lembrar(aqui); }
      guardarPerto();
    } catch { /* sem sinal agora: tenta na próxima */ } finally { localizando = false; }
  }
  function lembrar(aqui) {
    // Quem chega pelo lado do Paraguai vai para Foz, e o contrário. No meio da ponte não dá para saber: fica a tela atual.
    const sentido = Math.abs(aqui.leste) < 300 ? vista.sentido : aqui.leste < 0 ? 'foz' : 'cde';
    const tela = `${sentido}/${vista.modo}`;
    registrar({ tipo: 'perto', titulo: 'Você está perto da ponte', corpo: 'Toque para contar como está o trânsito.', tela });
    avisar('Você está perto da ponte. Como está o trânsito?', false, ['Marcar', () => responderPerto(tela)]);
    tocar('perto');
  }
  async function trocarPerto() {
    if (lembrarPerto) {
      lembrarPerto = false;
      guardarPerto();
      folhaAvisos('Lembrete desligado.');
      return;
    }
    folhaAvisos('Um momento, conferindo a localização…');
    try {
      const { metros } = ondeEstou(await localizar(false));
      lembrarPerto = true;
      chegada = { dentro: 0, lembrou: 0 };
      guardarPerto();
      await folhaAvisos(`Lembrete ligado. Você está a ${metros < 1000 ? `${Math.round(metros / 100) * 100} m` : `${(metros / 1000).toFixed(1).replace('.', ',')} km`} da ponte.`);
      if (metros < PERTO) { fechar(); conferirPerto(); }
    } catch (e) {
      folhaAvisos(e.code === 1 ? 'A localização está bloqueada para este app. Para liberar: segure o ícone do app (ou do Chrome), toque em Informações do app, Permissões, Localização, e permita. Depois volte aqui.'
        : 'Não consegui achar sua localização. Confira se ela está ligada no celular e tente de novo.');
    }
  }

  /* ---------- Tela ---------- */

  // Bonequinho com número, encostado no que foi marcado: um na luz do trânsito, outro na sirene.
  const quantos = (n, classe) => el('span', { className: `quantos ${classe}` }, icone('i-gente'), String(n));

  function desenhar() {
    $('sentido-texto').textContent = nomeSentido(vista.sentido);
    rotulo($('sentido'), `Sentido ${nomeSentido(vista.sentido)}. Tocar para inverter`);
    document.querySelectorAll('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === vista.modo));

    const [destino, origem] = vista.sentido === 'foz' ? ['foz', 'cde'] : ['cde', 'foz'];
    $('destino').replaceChildren(icone(CIDADES[destino][0]), CIDADES[destino][1]);
    $('origem').replaceChildren(icone(CIDADES[origem][0]), CIDADES[origem][1]);

    // Os botões são reaproveitados para não perder o foco nem toques seguidos.
    const area = $('luzes');
    const assinatura = `${vista.sentido}/${vista.modo}`;
    if (area.dataset.vista !== assinatura) {
      area.dataset.vista = assinatura;
      area.replaceChildren(...pontos().map(p => {
        const b = el('button', { className: 'luz' });
        b.dataset.ponto = p.id;
        b.addEventListener('click', () => folhaLuz(p));
        return b;
      }));
    }
    pontos().forEach((p, i) => {
      const s = situacao(p.id);
      const fila = filaVisivel(p.id);
      const { n: policia, tipos: [tipoPolicia] } = policiaEm(p.id);
      const b = area.children[i];
      b.dataset.cor = s.cor;
      b.dataset.fase = s.fase;
      b.style.setProperty('--resta', s.t === undefined ? '0%' : `${Math.round((1 - (agora() - s.t) / VALE) * 100)}%`);
      const cor = el('span', { className: 'cor' }, icone('i-' + s.cor));
      if (fila) cor.append(el('span', { className: 'selo f', textContent: fila.valor }));
      if (policia) cor.append(el('span', { className: 'selo p' }, iconePolicia(tipoPolicia?.tipo)), quantos(policia, 'da-policia'));
      if (s.fase !== 'nada') cor.append(quantos(s.n, 'do-transito'));
      if (s.outra) {
        const o = el('span', { className: 'outra' }, icone('i-' + s.outra));
        o.style.setProperty('--o', `var(--${s.outra})`);
        cor.append(o);
      }
      const detalhe = s.fase === 'nada' ? el('small', { textContent: policia ? 'só fiscalização' : COMPARTILHA && ligado === null ? 'buscando…' : 'sem relato' })
        : el('small', { textContent: idade(s.t) });
      b.replaceChildren(cor, el('span', { className: 'nome' }, p.nome, detalhe));
      rotulo(b, `${p.nome}: ` + (s.fase === 'nada' ? 'sem relato agora' : `${SIGNIFICADO[s.cor].toLowerCase()}, ${pessoas(s.n)}, ${idade(s.t)}`) +
        (s.outra ? `, opiniões divididas com ${SIGNIFICADO[s.outra].toLowerCase()}` : '') + (fila ? `, fila de ${fila.valor}` : '') +
        (policia ? `, fiscalização marcada por ${pessoas(policia)}${tipoPolicia ? `, ${tipoPolicia.nome}` : ''}` : '') + '. Tocar para ver e marcar');
    });
    if (COMPARTILHA) {
      escrever($('teste'), ligado ? 'Ao vivo' : ligado === null ? 'Conectando…' : 'Sem conexão');
      $('teste').dataset.estado = ligado ? 'ligado' : ligado === null ? 'buscando' : 'fora';
    }
    desenharFrase();
    desenharPedido();
    desenharAntes();
    desenharVeiculos();
    if ($('folha').open) folhaViva?.();
  }

  // A resposta em uma frase, em cima do mapa: o ponto mais travado deste caminho e onde é. Tocar mostra todos os caminhos.
  function desenharFrase() {
    const b = $('frase');
    const s = piorPonto(vista);
    b.dataset.cor = s.cor;
    b.dataset.fase = s.fase || 'nada';
    let grande;
    let miudo;
    if (s.cor === 'nada') {
      grande = !COMPARTILHA || ligado ? 'Ninguém marcou na última hora' : ligado === null ? 'Buscando informações…' : 'Sem conexão com a internet';
      miudo = !COMPARTILHA || ligado ? 'Toque numa luz e conte como está' : '';
    } else {
      const iguais = comRelato(vista).filter(x => x.cor === s.cor);
      grande = SIGNIFICADO[s.cor] + (s.fila ? `, fila de ${s.fila === '3h+' ? '3h+' : FILAS.find(f => f[1] === s.fila)[0]}` : '');
      // A fila é só dos pontos que a têm: os outros com a mesma cor aparecem à parte.
      const daFila = s.fila ? iguais.filter(x => x.fila === s.fila) : iguais;
      const resto = iguais.filter(x => !daFila.includes(x));
      const nomes = lista => lista.map(x => x.p.nome).join(', ');
      miudo = (daFila.length === pontos().length ? 'Em todos os pontos' : nomes(daFila)) +
        (resto.length > 1 && iguais.length === pontos().length ? '. Os outros também' : resto.length ? `. Também: ${nomes(resto)}` : `, ${idade(s.t)}`) + (s.fase === 'fraca' ? ' (pode ter mudado)' : '');
    }
    b.replaceChildren(icone('i-' + s.cor), el('span', {}, el('b', { textContent: grande }), ...(miudo ? [el('small', { textContent: miudo })] : [])));
    rotulo(b, `${nomeTela(vista)}: ${grande}. ${miudo ? `${miudo}. ` : ''}Tocar para ver todos os caminhos`);
  }

  // Uma linha embaixo do mapa: as duas últimas situações. O resto aparece ao tocar.
  function desenharAntes() {
    const b = $('antes');
    b.hidden = !COMPARTILHA;
    const ultimos = passos().slice(-2);
    const texto = historico ? `Sem relatos nas últimas ${HORAS_HISTORICO} horas` : historicoFalhou ? 'Histórico indisponível agora' : 'Buscando o histórico…';
    b.replaceChildren(icone('i-relogio'), ...(ultimos.length
      ? ultimos.flatMap((p, i) => [...(i ? ['→'] : []), el('span', {}, bola(p.cor), el('b', { textContent: SIGNIFICADO[p.cor] }), hora(p.t))])
      : [tr(texto)]), el('span', { className: 'seta', textContent: '›' }));
    rotulo(b, `O que aconteceu antes: ${ultimos.length ? ultimos.map(p => `${SIGNIFICADO[p.cor].toLowerCase()} às ${hora(p.t)}`).join(', depois ') : texto}. Tocar para ver tudo`);
  }

  // Embaixo do mapa: Pedir e, ao lado, Responder quando alguém pediu ou Marcar quando ninguém pediu.
  function desenharPedido() {
    const meu = meuPedido();
    const pedir = $('pedir');
    pedir.dataset.estado = meu ? 'meu' : 'livre';
    pedir.replaceChildren(icone('i-mao'), el('span', {}, meu ? 'Pedido' : 'Pedir', ...(meu ? [el('small', { textContent: `até ${hora(meu.t + VALE_PEDIDO)}` })] : [])));
    rotulo(pedir, meu ? `Seu pedido está ativo, até ${hora(meu.t + VALE_PEDIDO)}` : 'Pedir atualização');
    const n = pedidosDosOutros().length;
    const marcar = $('marcar');
    marcar.dataset.estado = n ? 'responder' : 'marcar';
    marcar.replaceChildren(icone(n ? 'i-gente' : 'i-pino'), el('span', { textContent: n ? 'Responder' : 'Marcar' }), ...(n ? [el('b', { textContent: n > 99 ? '99+' : String(n) })] : []));
    rotulo(marcar, n ? `Responder a ${pessoas(n)}` : 'Marcar');
    // Bolinha nos botões de sentido e modo: há pedido em outra tela.
    const ha = onde => pedidos(onde).some(v => v.quem !== 'eu');
    const outro = vista.sentido === 'foz' ? 'cde' : 'foz';
    const noOutro = Object.keys(MODOS).some(modo => ha({ sentido: outro, modo }));
    $('sentido').classList.toggle('com-pedido', noOutro);
    if (noOutro) rotulo($('sentido'), `Sentido ${nomeSentido(vista.sentido)}. Tocar para inverter. Há pedido de atualização no outro sentido`);
    document.querySelectorAll('[data-modo]').forEach(m => {
      const tem = m.dataset.modo !== vista.modo && ha({ ...vista, modo: m.dataset.modo });
      m.classList.toggle('com-pedido', tem);
      rotulo(m, MODOS[m.dataset.modo] + (tem ? ', há pedido de atualização' : ''));
    });
  }

  /* ---------- Veículos ---------- */

  // Cada faixa é uma fita com os veículos repetidos duas vezes. Só a fita se move, e ao andar
  // uma repetição inteira ela volta ao início sem emenda: muitos carros, com duas animações.
  // Medidas em "carros" (a altura de um veículo): distância entre eles e velocidade por segundo.
  const TINTAS = ['#faf7e9', '#ffad56', '#75eecb', '#9ebaff', '#ff8f8f', '#c9d6da', '#ffe07a'];
  const TRANSITO = {
    verde: { distancia: 4.2, velocidade: 3.6 },
    amarelo: { distancia: 1.55, velocidade: 0.7 },
    vermelho: { distancia: 1.14, espera: 4000, passo: 900 }, // fila: para, anda um carro, para
  };
  let parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fitas = [];

  function moverFita(fita, n, distancia, t, faixa) {
    const y = i => `translateY(${-i * distancia}px)`;
    if (!t.espera) {
      const duracao = (n * distancia) / (t.velocidade * (faixa ? 1.2 : 1));
      return fita.animate([{ transform: y(0) }, { transform: y(n) }], { duration: duracao * 1000, iterations: Infinity });
    }
    const ciclo = t.espera + t.passo;
    const quadros = [];
    for (let i = 0; i < n; i++) {
      quadros.push({ transform: y(i), offset: i / n },
        { transform: y(i), offset: (i + t.espera / ciclo) / n, easing: 'ease-in-out' });
    }
    quadros.push({ transform: y(n), offset: 1 });
    return fita.animate(quadros, { duration: n * ciclo, iterations: Infinity });
  }

  function desenharVeiculos() {
    const g = $('veiculos');
    // Vale o ponto mais travado deste caminho, como na frase. Sem nenhum relato, pista vazia.
    const { cor, fase } = piorPonto(vista);
    g.hidden = vista.modo === 'pe' || cor === 'nada';
    g.dataset.fase = fase || 'nada';
    const { clientWidth: largura, clientHeight: altura } = g.parentElement;
    const assinatura = g.hidden || !altura ? '' : [vista.sentido, vista.modo, cor, largura, altura].join('/');
    if (g.dataset.assinatura === assinatura) return;
    g.dataset.assinatura = assinatura;
    fitas.forEach(f => f.cancel());
    fitas = [];
    if (!assinatura) { g.replaceChildren(); return; }

    const t = TRANSITO[cor];
    const carro = Math.min(24, largura * 0.05) * (42 / 22);
    const distancia = t.distancia * carro;
    const n = Math.ceil(altura / distancia);
    g.replaceChildren(...[0, 1].map(faixa => {
      const fita = el('div', { className: 'fita' });
      for (let i = 0; i < n * 2; i++) {
        const k = (i % n) + faixa * 3;
        const s = icone('v-' + vista.modo);
        s.setAttribute('fill', TINTAS[(k * 3) % TINTAS.length]);
        // Desalinha um pouco os carros, sem deixar encostar.
        const folga = ((k * 0.618) % 1) * (distancia - carro) * 0.6;
        s.style.top = `${i * distancia + folga}px`;
        fita.append(s);
      }
      const animacao = moverFita(fita, n, distancia, { ...t, velocidade: t.velocidade * carro }, faixa);
      animacao.currentTime = faixa * 1700; // as faixas não andam juntas
      if (parado) animacao.pause();
      fitas.push(animacao);
      return fita;
    }));
  }

  function mostrarPausa() {
    $('pausa').replaceChildren(icone(parado ? 'i-tocar' : 'i-pausa'));
    document.querySelector('.mapa').classList.toggle('pausado', parado);
    fitas.forEach(f => (parado ? f.pause() : f.play()));
    rotulo($('pausa'), parado ? 'Continuar animação' : 'Pausar animação');
  }

  /* ---------- Folhas ---------- */

  let relogioFolha;
  let folhaViva = null;       // refaz o cartão aberto quando os dados mudam
  let abriuEm = -Infinity;    // o conteúdo acabou de mudar embaixo do dedo
  let mudouSozinha = -Infinity;
  let botoesDeAntes = [];     // onde estava cada botão quando o cartão mudou sozinho
  let ultimoClique = null;
  function abrir(titulo, ...conteudo) {
    if (encerrado) return;
    clearInterval(relogioFolha);
    folhaViva = null;
    abriuEm = performance.now();
    $('folha').classList.remove('compacta', 'pedem');
    document.querySelector('.luz.alvo')?.classList.remove('alvo');
    escrever($('folha-titulo'), titulo);
    $('folha-corpo').replaceChildren(...conteudo);
    if (!$('folha').open) $('folha').showModal();
    $('folha').scrollTop = 0;
  }
  const fechar = () => $('folha').close();

  function escolha(itens, atual, aoEscolher) {
    const caixa = el('div', { className: 'opcoes' });
    itens.forEach(([valor, nome]) => {
      const b = el('button', { textContent: nome });
      b.setAttribute('aria-pressed', valor === atual);
      b.addEventListener('click', () => {
        caixa.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b));
        aoEscolher(valor);
      });
      caixa.append(b);
    });
    return caixa;
  }
  // Os tipos de polícia pelo ícone, com o nome pequeno embaixo só na hora de escolher.
  function escolhaTipo(atual, aoEscolher) {
    const tipos = Object.entries(POLICIAS);
    const caixa = escolha(tipos, atual, aoEscolher);
    caixa.className = 'tipos';
    [...caixa.children].forEach((b, i) => b.prepend(iconePolicia(tipos[i][0])));
    return caixa;
  }
  const botao = (texto, classe, acao) => {
    const b = el('button', { textContent: texto, className: classe });
    b.addEventListener('click', acao);
    return b;
  };

  // Se a luz ficou de outra cor, diz por quê: sem isso, parece que a marcação falhou.
  const efeito = (p, cor) => {
    const s = situacao(p.id);
    return s.cor === cor ? `Vale até ${hora(agora() + VALE)}` : `As marcações mais novas dizem ${SIGNIFICADO[s.cor].toLowerCase()}`;
  };
  const respondeA = (pedido, p, tipo) => { const alvo = alvoDe(pedido); return alvo ? alvo.tipo === tipo && alvo.p.id === p.id : tipo === 'cor'; };
  function marcar(p, cor) {
    const esperando = pedidosDosOutros().filter(v => respondeA(v, p, 'cor')).length;
    alterar(() => `${p.nome}: ${SIGNIFICADO[cor].toLowerCase()}. ${esperando && situacao(p.id).cor === cor ? `Você respondeu a ${pessoas(esperando)}` : efeito(p, cor)}`, () => {
      votar(p.id, 'cor', cor);
      // Quem diz que está fluindo retira a fila que tinha marcado ali.
      if (cor === 'verde') dados.votos = dados.votos.filter(v => !(v.quem === 'eu' && v.tipo === 'fila' && chavesDe(p.id).includes(v.k)));
    });
  }
  function marcarFila(p, fila) {
    const cor = fila === '30m' ? 'amarelo' : 'vermelho';
    alterar(() => `${p.nome}: fila de ${FILAS.find(f => f[1] === fila)[0]}. ${efeito(p, cor)}`, () => {
      votar(p.id, 'fila', fila);
      votar(p.id, 'cor', cor);
    });
  }
  // Quem chama diz se é para marcar ou tirar, conforme o que o botão mostrava. policia: false, true ou um tipo de POLICIAS.
  function marcarPolicia(p, policia) {
    const falta = policia ? 0 : policiaEm(p.id).faltam - 1;
    alterar(`${p.nome}: ${policia ? `fiscalização no local${POLICIAS[policia] ? `, ${POLICIAS[policia]}` : ''}` : falta > 0 ? 'você avisou que saiu. Falta mais 1 pessoa' : 'sem fiscalização'}`, () => votar(p.id, 'policia', policia));
  }

  // Tira só o que é meu nesta luz; o que os outros marcaram continua.
  function tirar(p, tipos, texto) {
    const chaves = chavesDe(p.id);
    alterar(`${p.nome}: ${texto}`, () => {
      dados.votos = dados.votos.filter(v => !(v.quem === 'eu' && chaves.includes(v.k) && tipos.includes(v.tipo)));
    });
  }

  // O cartão da luz faz tudo e continua aberto, para marcar mais de uma coisa (parado e polícia, por exemplo).
  let mudouNoCartao = false;
  function folhaLuz(p, sozinha = false) {
    const s = situacao(p.id);
    // A situação em uma linha; com opiniões diferentes, os votos dos 20 min aparecem no lugar da idade.
    const divididos = s.contagem.length > 1;
    let relato = 'Trânsito sem relato';
    // Se a contagem dos 20 min aponta outra cor, diz de onde veio esta.
    if (divididos) relato = SIGNIFICADO[s.cor] + (s.contagem.some(c => c.n > s.n) ? ', pelas marcações mais novas' : ' agora');
    else if (s.fase !== 'nada') relato = `${SIGNIFICADO[s.cor]}, ${idade(s.t)}, ${pessoas(s.n)}` + (s.fase === 'fraca' ? ' (pode ter mudado)' : '');
    else if (s.ultimo) relato = `Sem relato agora. Último: ${SIGNIFICADO[s.ultimo.valor].toLowerCase()}, ${quando(s.ultimo.t)}`;
    const filaNaLuz = filaVisivel(p.id)?.valor;
    if (filaNaLuz) relato += `, fila de ${filaNaLuz}`;
    if (divididos) relato += `. Nos últimos 20 min: ${s.contagem.map(c => `${SIGNIFICADO[c.cor].toLowerCase()} ${c.n}`).join(', ')}`;

    // As opções acesas são as minhas: tocar de novo em uma delas tira a marcação.
    const minha = tipo => doTipo(p.id, tipo).find(v => v.quem === 'eu' && v.valor && agora() - v.t < VALE)?.valor;
    const [cor, fila] = [minha('cor'), minha('fila')];
    const { n: policia, minha: policiaMinha, disseQueSaiu, faltam, tipos } = policiaEm(p.id);
    if (policia) relato += `. Fiscalização: ${pessoas(policia)}${tipos.length ? ` (${tipos[0].nome})` : ''}${faltam < Math.min(SAIDAS, policia) ? ', 1 disse que saiu' : ''}`;
    const fazer = acao => () => {
      const lugar = [...$('folha-corpo').querySelectorAll('button')].indexOf(document.activeElement);
      mudouNoCartao = true;
      folhaViva = null; // o cartão é refeito logo abaixo
      acao();
      folhaLuz(p);
      if (lugar >= 0) [...$('folha-corpo').querySelectorAll('button')][lugar]?.focus({ preventScroll: true });
    };
    const opcao = (tom, desenho, nome, marcada, acao) => {
      const b = botao('', '', fazer(acao));
      b.dataset.cor = tom;
      b.setAttribute('aria-pressed', marcada);
      b.append(el('span', { className: 'disco' }, desenho), tr(nome));
      return b;
    };
    const partes = [el('p', { className: 'relato', textContent: relato })];
    const situar = c => opcao(c, icone('i-' + c), SIGNIFICADO[c], cor === c,
      () => (cor === c ? tirar(p, ['cor', 'fila'], 'sua marcação foi tirada') : marcar(p, c))); // a fila sozinha ficaria numa luz sem relato
    const filas = escolha(FILAS.map(([, curto]) => [curto, curto]), fila, v => fazer(() => (fila === v ? tirar(p, ['fila'], 'sua fila foi tirada') : marcarFila(p, v)))());
    filas.classList.add('filas');
    filas.prepend(el('span', { textContent: 'Fila' }));
    partes.push(el('div', { className: 'operacoes' },
      situar('vermelho'), opcao('policia', icone('i-sirene'), 'Fiscalização', policiaMinha, () => (policiaMinha ? tirar(p, ['policia'], 'sua marcação de fiscalização foi tirada') : marcarPolicia(p, true))), situar('amarelo'), situar('verde')));
    if (policiaMinha) {
      const tipo = minha('policia');
      const quais = escolhaTipo(tipo, v => fazer(() => marcarPolicia(p, tipo === v || v))()); // tocar de novo tira só o tipo
      partes.push(quais);
    }
    partes.push(filas);
    const tenho = cor || fila || policiaMinha;
    if (tenho) partes.push(el('p', { className: 'dica', textContent: 'Marcou sem querer? Toque de novo para tirar.' }));
    if (disseQueSaiu) partes.push(el('p', { className: 'dica', textContent: 'Você avisou que a fiscalização saiu. O alerta some quando mais 1 pessoa confirmar.' }));
    const outrosViram = policia && !policiaMinha && !disseQueSaiu; // marcar de novo confirma; dizer que saiu é outro botão
    if (mudouNoCartao || tenho || outrosViram) {
      const fim = el('div', { className: 'fim' });
      if (tenho) fim.append(botao('Tirar tudo que marquei', 'apagar', fazer(() => tirar(p, ['cor', 'fila', 'policia'], 'suas marcações foram tiradas'))));
      if (outrosViram) fim.append(botao('Fiscalização saiu', '', fazer(() => marcarPolicia(p, false))));
      if (mudouNoCartao) fim.append(botao('Pronto', 'principal', fechar));
      partes.push(fim);
    }
    if (sozinha) {
      // Atualização de fundo: só troca os botões se algum mudou, para não perder toque nem foco.
      const html = lista => lista.map(e => e.outerHTML).join('');
      const [linha, ...resto] = $('folha-corpo').children;
      if (html(resto) === html(partes.slice(1))) {
        if (linha.textContent !== tr(relato)) escrever(linha, relato);
        return;
      }
      mudouSozinha = performance.now();
      botoesDeAntes = [...$('folha-corpo').querySelectorAll('button')].map(b => [b.getBoundingClientRect(), b.textContent]);
    }
    abrir(p.nome, ...partes);
    $('folha').classList.add('compacta');
    folhaViva = () => folhaLuz(p, true);
  }

  function pedir(valor) {
    alterar(`Pedido feito. Vale até ${hora(agora() + VALE_PEDIDO)} ou até alguém responder`, () => votar('pedido', 'pedido', valor));
    convidarAvisos();
  }
  function tocarPedido() {
    if (meuPedido()) folhaMeuPedido();
    else folhaPedir();
  }
  const caminhoAtual = (p = null) => el('div', { className: 'quem' }, icone('i-' + vista.modo), el('b', { textContent: nomeSentido(vista.sentido) + (p ? `, ${p.nome.toLowerCase()}` : '') }));

  // Quem pede diz o que quer saber e toca no lugar.
  function folhaPedir(tipo = 'cor') {
    const oque = (valor, desenho, nome) => {
      const b = botao('', '', () => folhaPedir(valor));
      b.append(icone(desenho), tr(nome));
      b.setAttribute('aria-pressed', valor === tipo);
      return b;
    };
    const foco = document.activeElement?.closest?.('.oque') && [...document.activeElement.parentNode.children].indexOf(document.activeElement);
    abrir('O que você quer saber?', caminhoAtual(),
      el('div', { className: 'oque' }, oque('cor', 'i-' + vista.modo, 'Trânsito'), oque('policia', 'i-sirene', 'Fiscalização')),
      el('div', { className: 'lugares' }, ...pontos().map(p => botao(p.nome, '', () => { fechar(); pedir(`${tipo}:${p.id}`); }))));
    $('folha').classList.add('compacta', 'pedem');
    if (typeof foco === 'number') $('folha-corpo').querySelectorAll('.oque button')[foco].focus({ preventScroll: true });
  }

  // Quem responde vê um lugar só, marcado no mapa, e resolve com um toque.
  function responderPedido() {
    const pedido = pedidosDosOutros()[0];
    const alvo = alvoDe(pedido);
    if (!alvo) return folhaResponder(pedido.t);
    const { tipo, p } = alvo;
    const opcao = (tom, desenho, nome, acao) => {
      const b = botao('', '', () => { fechar(); acao(); });
      b.dataset.cor = tom;
      b.append(el('span', { className: 'disco' }, icone(desenho)), tr(nome));
      return b;
    };
    const opcoes = tipo === 'policia'
      ? [opcao('policia', 'i-sirene', 'Sim', () => responderFiscal(p, true)), opcao('nenhuma', 'i-xis', 'Não', () => responderFiscal(p, false))]
      : ['vermelho', 'amarelo', 'verde'].map(cor => opcao(cor, 'i-' + cor, SIGNIFICADO[cor], () => marcar(p, cor)));
    const tambem = !meuPedido() && botao('Também quero saber', 'apagar', () => { fechar(); pedir(pedido.valor); });
    abrir(pergunta(pedido), caminhoAtual(tipo === 'policia' ? p : null),
      el('div', { className: `operacoes ${tipo === 'policia' ? 'duas' : 'tres'}` }, ...opcoes),
      el('div', { className: 'fim' }, el('span', { textContent: 'Não responda dirigindo' }), ...(tambem ? [tambem] : [])));
    $('folha').classList.add('compacta', 'pedem');
    document.querySelector(`.luz[data-ponto=${p.id}]`)?.classList.add('alvo'); // o ponto antigo não tem luz
  }
  function responderFiscal(p, tem) {
    const n = pedidosDosOutros().filter(v => respondeA(v, p, 'policia')).length;
    const meuTipo = doTipo(p.id, 'policia').find(v => v.quem === 'eu' && agora() - v.t < VALE)?.valor;
    alterar(`${p.nome}: ${tem ? 'fiscalização segurando a fila' : 'fiscalização não segura a fila'}${n ? `. Você respondeu a ${pessoas(n)}` : ''}`, () => votar(p.id, 'policia', tem && (meuTipo || true)));
  }

  function folhaMeuPedido() {
    const meu = meuPedido();
    const alvo = alvoDe(meu);
    const outros = pedidosDosOutros().length;
    abrir('Seu pedido está ativo', caminhoAtual(alvo?.p),
      el('p', { textContent: `${!alvo ? 'Atualização' : alvo.tipo === 'policia' ? 'Fiscalização' : 'Trânsito'}. Vale até ${hora(meu.t + VALE_PEDIDO)} ou até alguém responder.` }),
      ...(outros ? [botao(`Responder a ${pessoas(outros)}`, 'cheia principal', responderPedido)] : []),
      botao('Cancelar meu pedido', 'cheia', () => {
        fechar();
        alterar('Pedido cancelado', () => { dados.votos = dados.votos.filter(v => !(v.quem === 'eu' && v.k === chave('pedido'))); });
      }));
    $('folha').classList.add('compacta');
  }

  // Troca o sentido e o modo sem sair do cartão.
  function trocaCaminho(refazer) {
    const ir = novo => { vista = { ...vista, ...novo }; folhaViva = null; salvar(); desenhar(); refazer(); };
    const troca = botao(nomeSentido(vista.sentido), '', () => ir({ sentido: vista.sentido === 'foz' ? 'cde' : 'foz' }));
    troca.append(icone('i-troca'));
    rotulo(troca, `Sentido ${nomeSentido(vista.sentido)}. Tocar para inverter`);
    return el('div', { className: 'caminho' }, troca, ...Object.keys(MODOS).map(modo => {
      const b = botao('', '', () => ir({ modo }));
      b.append(icone('i-' + modo));
      rotulo(b, MODOS[modo]);
      b.setAttribute('aria-pressed', modo === vista.modo);
      return b;
    }));
  }

  // Resposta com um toque. Aqui tocar sempre marca de novo: "continua lento" também é resposta.
  // quantos = 0: ninguém pediu, é o lembrete de quem está perto; aí a pessoa pode trocar o sentido e o modo.
  function folhaResponder(desde, quantos = pedidos().length) {
    const refazer = acao => () => {
      const lugar = [...$('folha-corpo').querySelectorAll('button')].indexOf(document.activeElement);
      mudouNoCartao = true;
      acao();
      folhaResponder(desde, quantos);
      if (lugar >= 0) [...$('folha-corpo').querySelectorAll('button')][lugar]?.focus({ preventScroll: true });
    };
    const linhas = pontos().map(p => {
      const minha = doTipo(p.id, 'cor').find(v => v.quem === 'eu' && v.t > desde)?.valor;
      return el('div', { className: 'resposta' }, el('b', { textContent: p.nome }), ...['vermelho', 'amarelo', 'verde'].map(cor => {
        const b = botao(SIGNIFICADO[cor], '', refazer(() => marcar(p, cor)));
        b.dataset.cor = cor;
        b.setAttribute('aria-pressed', minha === cor);
        rotulo(b, `${p.nome}: ${SIGNIFICADO[cor].toLowerCase()}`);
        return b;
      }));
    });
    const fim = el('div', { className: 'fim' }, mudouNoCartao ? botao('Pronto', 'principal', fechar)
      : quantos ? botao('Também quero saber', 'apagar', () => folhaPedir()) : botao('Agora não', 'apagar', fechar));
    if (quantos) {
      abrir(tituloPedido(quantos),
        el('p', { className: 'relato', textContent: `${nomeTela(vista)}. Está vendo a ponte? Toque em como está agora.` }), ...linhas, fim);
    } else {
      abrir('Como está a ponte agora?', el('p', { className: 'relato', textContent: 'Confira o sentido e toque no que está vendo.' }), trocaCaminho(() => folhaResponder(desde, 0)), ...linhas, fim);
    }
    $('folha').classList.add('compacta');
  }

  // Para quem ainda não sabe que dá para tocar na luz: escolhe o lugar e cai no mesmo cartão.
  function folhaMarcar() {
    abrir('Onde você quer marcar?', trocaCaminho(folhaMarcar),
      el('div', { className: 'lugares' }, ...pontos().map(p => botao(p.nome, '', () => folhaLuz(p)))));
    $('folha').classList.add('compacta');
  }

  function folhaMenu() {
    const outro = idioma.atual === 'es' ? 'pt' : 'es';
    const desfazerUltima = botao('Desfazer última marcação', '', () => { fechar(); desfazer(); });
    desfazerUltima.disabled = !desfeitos.length;
    const trocaIdioma = botao('', '', async () => { await idioma.escolher(outro); location.reload(); }); // as marcações estão guardadas e seguem depois de recarregar
    trocaIdioma.textContent = outro === 'es' ? 'Español' : 'Português'; // cada idioma com o próprio nome
    trocaIdioma.lang = outro;
    const lista = el('div', { className: 'lista' }, trocaIdioma,
      ...(COMPARTILHA ? [botao('Enviar feedback', '', folhaFeedback)] : []),
      botao(dados.emCurso ? 'Travessia em andamento' : 'Registrar travessia', '', folhaTravessia),
      botao('Horários', '', folhaHorarios),
      botao('Resumo da ponte', '', folhaResumo),
      botao('Câmeras ao vivo', '', folhaCameras),
      botao('Sons de alerta', '', folhaSons),
      botao('Notificações', '', () => folhaAvisos()),
      botao('Enviar no WhatsApp', '', enviarWhatsApp),
      desfazerUltima,
      botao('Como ler as luzes', '', folhaCores),
      botao('Limpar minhas marcações desta tela', '', () => {
        fechar();
        const daqui = pontos().map(p => chave(p.id));
        if (!dados.votos.some(v => v.quem === 'eu' && daqui.includes(v.k))) return avisar('Você não tem marcações nesta tela', false);
        alterar('Suas marcações desta tela foram limpas', () => { dados.votos = dados.votos.filter(v => v.quem !== 'eu' || !daqui.includes(v.k)); });
      }));
    abrir('Mais opções', lista);
  }

  /* O texto fica guardado neste aparelho até o servidor confirmar: fechar o cartão ou ficar sem internet não perde o que foi escrito.
     O código do recado só muda depois do envio, então tentar de novo não duplica. */
  const RASCUNHO = CHAVE + ':feedback';
  function folhaFeedback() {
    let rascunho = {};
    try { rascunho = JSON.parse(localStorage.getItem(RASCUNHO)) || {}; } catch { /* começa vazio */ }
    const id = rascunho.id || sortearCodigo();
    const campo = el('textarea', { id: 'feedback', rows: 5, maxLength: 1000, required: true, value: rascunho.texto || '' });
    const mandar = el('button', { className: 'cheia principal', textContent: 'Enviar' });
    const estado = el('p', { className: 'miudo' });
    estado.setAttribute('role', 'status');
    const guardar = () => { try { localStorage.setItem(RASCUNHO, JSON.stringify({ id, texto: campo.value })); } catch { /* vale só com o cartão aberto */ } };
    campo.addEventListener('input', guardar);
    const form = el('form', { className: 'recado' }, el('label', { htmlFor: 'feedback' }, 'O que deu certo, o que deu errado ou o que falta?'), campo, mandar, estado);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const texto = campo.value.trim();
      if (!texto) { campo.focus(); return; }
      guardar();
      mandar.disabled = campo.readOnly = true;
      escrever(estado, 'Enviando…');
      try {
        await chamar('enviar_feedback', { p_id: id, p_texto: texto, p_tela: `${vista.sentido}/${vista.modo}`, p_celular: `${innerWidth}x${innerHeight} ${idioma.atual} ${navigator.userAgent}`.slice(0, 300) });
        try { localStorage.removeItem(RASCUNHO); } catch { /* sem armazenamento */ }
        // Se a pessoa já fechou ou abriu outro cartão, não mexe nele.
        if (form.isConnected && $('folha').open) abrir('Obrigado!', el('p', { textContent: 'Seu feedback foi enviado e ajuda a melhorar o app.' }), botao('Pronto', 'cheia principal', fechar));
        else avisar('Seu feedback foi enviado', false);
      } catch (erro) {
        mandar.disabled = campo.readOnly = false;
        const falha = erro.status === 429 ? 'Muitos recados agora. Seu texto ficou guardado aqui: tente mais tarde.' : 'Não foi enviado. Seu texto ficou guardado aqui: confira a internet e tente de novo.';
        escrever(estado, falha);
        if (!form.isConnected || !$('folha').open) avisar(falha, false);
      }
    });
    abrir('Enviar feedback', el('p', { textContent: 'O app está em teste, e a sua opinião ajuda a melhorar.' }), form,
      el('p', { className: 'miudo', textContent: 'Só quem cuida do app lê. Não pedimos seu nome: vão junto o caminho aberto na tela, o tamanho da tela e o tipo de celular e navegador.' }));
  }

  // Pontos com relato válido num sentido e modo, com a fila de cada um.
  const comRelato = onde => PONTOS[onde.modo]
    .map(p => ({ p, ...situacao(p.id, onde), fila: filaVisivel(p.id, onde)?.valor }))
    .filter(s => s.fase !== 'nada');

  // Resumo de um caminho: vale o ponto mais travado.
  function piorPonto(onde) {
    const lista = comRelato(onde);
    if (!lista.length) return { cor: 'nada' };
    // Com dois pontos iguais, vale o relato mais recente.
    const pior = lista.reduce((a, b) => ((CORES.indexOf(b.cor) - CORES.indexOf(a.cor) || b.t - a.t) > 0 ? b : a));
    return { ...pior, fila: FILAS.map(f => f[1]).filter(f => lista.some(s => s.cor === pior.cor && s.fila === f)).at(-1) }; // a fila de um ponto lento não vai junto com o parado de outro
  }

  function folhaResumo() {
    const rolagem = folhaViva === folhaResumo ? $('folha').scrollTop : 0;
    const blocos = ['cde', 'foz'].flatMap(sentido => [
      el('h3', { textContent: nomeSentido(sentido) }),
      el('div', { className: 'lista' }, ...Object.keys(MODOS).map(modo => {
        const s = piorPonto({ sentido, modo });
        const b = el('button', { className: 'resumo' }, bola(s.cor), el('b', { textContent: MODOS[modo] }),
          el('span', { textContent: SIGNIFICADO[s.cor] + (s.fila ? `, fila de ${s.fila}` : '') }),
          el('small', { textContent: s.t ? idade(s.t) : '' }));
        b.addEventListener('click', () => { vista = { sentido, modo }; salvar(); desenhar(); fechar(); });
        return b;
      })),
    ]);
    abrir('Resumo da ponte', el('p', { textContent: 'Mostra o ponto mais travado de cada caminho. Toque para abrir no mapa.' }), ...blocos);
    $('folha').scrollTop = rolagem;
    folhaViva = folhaResumo;
  }

  function folhaAntes() {
    const rolagem = folhaViva === folhaAntes ? $('folha').scrollTop : 0;
    const atual = piorPonto(vista);
    const linhas = momentos().reverse().flatMap(m => {
      const daqui = pontos().map(p => ({ nome: p.nome, ...m.pontos[p.id] }));
      const linha = (desenho, titulo, lista, tipo, extra = '') => lista.length && { t: Math.max(...lista.map(p => p[tipo].t)), e: el('li', {}, el('div', {}, desenho,
        el('span', {}, el('b', { textContent: titulo }), el('small', { textContent: (lista.length === daqui.length ? 'Em todos os pontos' : lista.map(p => p.nome).join(', ')) + extra })),
        el('time', { textContent: hora(Math.max(...lista.map(p => p[tipo].t))) }))) };
      return [
        ...[...Object.keys(POLICIAS), null].map(qual => linha(iconePolicia(qual, 'sirene'), 'Fiscalização',
          daqui.filter(p => p.policia?.valor && (POLICIAS[p.policia.valor] ? p.policia.valor : null) === qual), 'policia')),
        ...[...CORES].reverse().map(cor => {
          const lista = daqui.filter(p => p.cor?.valor === cor);
          const fila = FILAS.map(f => f[1]).filter(f => lista.some(p => p.fila?.valor === f)).at(-1);
          return linha(bola(cor), SIGNIFICADO[cor], lista, 'cor', fila ? `, fila de ${fila}` : '');
        }),
        linha(icone('i-sirene'), 'Disseram que a fiscalização saiu', daqui.filter(p => p.policia && !p.policia.valor), 'policia'),
      ].filter(Boolean).sort((a, b) => b.t - a.t).map(l => l.e);
    });
    abrir('O que aconteceu antes', trocaCaminho(folhaAntes),
      el('div', { className: 'agora' }, bola(atual.cor), el('span', {}, el('b', { textContent: 'Agora: ' }),
        atual.cor === 'nada' ? 'sem relato na última hora' : `${SIGNIFICADO[atual.cor].toLowerCase()}${atual.fila ? `, fila de ${atual.fila}` : ''}${idade(atual.t) === 'agora' ? '' : `, ${idade(atual.t)}`}`)),
      el('h3', { textContent: `Últimas ${HORAS_HISTORICO} horas` }),
      linhas.length ? el('ul', { className: 'historico passado' }, ...linhas)
        : el('p', { textContent: historico ? 'Ninguém marcou este caminho nesse tempo.' : 'Não foi possível buscar o histórico agora. Confira a internet.' }));
    $('folha').scrollTop = rolagem;
    folhaViva = folhaAntes;
  }

  function folhaCameras() {
    abrir('Câmeras ao vivo',
      el('p', { textContent: 'As imagens são de outros sites e podem sair do ar.' }),
      el('div', { className: 'lista' }, ...CAMERAS.map(([href, nome]) => el('a', { href, target: '_blank', rel: 'noopener', textContent: nome }))));
  }

  // A polícia fica de fora do texto de propósito: a mensagem fala só do trânsito.
  function textoWhatsApp() {
    const linhas = comRelato(vista).map(s => `• ${s.p.nome}: ${SIGNIFICADO[s.cor].toLowerCase()}${s.fila ? `, fila de ${s.fila}` : ''} (às ${hora(s.t)})`);
    return linhas.length && tr([`*Ponte da Amizade*, ${nomeSentido(vista.sentido)}, ${MODOS[vista.modo].toLowerCase()}`, ...linhas].join('\n'));
  }

  function enviarWhatsApp() {
    const texto = textoWhatsApp();
    if (!texto) {
      abrir('Enviar no WhatsApp', el('p', { textContent: 'Ninguém marcou esta tela na última hora. Marque como está a ponte e tente de novo.' }));
      return;
    }
    abrir('Enviar no WhatsApp', el('p', { className: 'mensagem', textContent: texto }),
      el('a', { className: 'cheia principal', href: 'https://wa.me/?text=' + encodeURIComponent(texto), target: '_blank', rel: 'noopener', textContent: 'Escolher a conversa' }));
  }

  function folhaCores() {
    const linha = (desenho, titulo, texto) => el('div', {}, desenho, el('span', {}, el('b', { textContent: titulo }), el('br'), texto));
    const fraca = bola('vermelho');
    fraca.style.cssText = 'background:color-mix(in srgb,var(--vermelho) 38%,#17323d);color:#fff';
    abrir('Como ler as luzes', el('div', { className: 'fases' },
      linha(bola('vermelho'), 'Cor forte', `Alguém marcou nos últimos ${FORTE / MINUTO} minutos.`),
      linha(fraca, 'Cor fraca', `Marcado há mais de ${FORTE / MINUTO} minutos. Pode já ter mudado.`),
      linha(bola('nada'), 'Cinza', 'Ninguém marcou na última hora.')),
    el('div', { className: 'tipos nomes' }, ...[...Object.entries(POLICIAS), [null, 'Fiscalização']].map(([tipo, nome]) => el('span', {}, iconePolicia(tipo), nome))),
    el('p', { textContent: 'Marque só a fiscalização na ponte ou na aduana que deixa a fila mais lenta. Não use para avisar de blitz.' }),
    el('p', { textContent: 'O anel em volta da luz vai se esvaziando até a marcação sumir. Uma segunda luz pequena no canto avisa que há opiniões diferentes.' }),
    el('p', { textContent: `A mão embaixo do mapa pede atualização a quem está com o app aberto. O pedido vale ${VALE_PEDIDO / MINUTO} minutos ou até alguém responder. Uma bolinha lilás no sentido, na moto, no carro ou no a pé mostra que há pedido ali.` }));
  }

  // Com uma travessia esquecida, a entrada na fila já é conhecida; sem ela, conta de agora para trás.
  function formMinutos(aberta) {
    // Já se sabe quando entrou na fila: não pode ter levado mais do que o tempo que passou.
    const maximo = aberta ? Math.min(1440, Math.floor((Date.now() - aberta.inicio) / 60000)) : 1440;
    const campo = el('input', { type: 'number', min: 1, max: maximo, step: 1, required: true, inputMode: 'numeric', id: 'minutos' });
    const form = el('form', { className: 'minutos' }, el('label', { htmlFor: 'minutos' }, 'Quantos minutos levou?', campo), el('button', { textContent: 'Salvar' }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const tempo = campo.valueAsNumber * 60000;
      const inicio = aberta ? aberta.inicio : Date.now() - tempo;
      fechar();
      alterar(`Travessia registrada: ${duracao(tempo)}`, () => {
        dados.travessias.push({ ...(aberta || vista), inicio, fim: inicio + tempo });
        if (aberta) dados.emCurso = null;
      });
    });
    return form;
  }

  function folhaTravessia() {
    const t = dados.emCurso;
    if (!t) {
      abrir('Registrar travessia',
        el('p', { textContent: `${nomeSentido(vista.sentido)}, ${MODOS[vista.modo].toLowerCase()}. Inicie ao entrar na fila e finalize quando terminar. Pode fechar o app no meio.` }),
        botao('Iniciar agora', 'cheia principal', () => {
          alterar('Travessia iniciada', () => { dados.emCurso = { inicio: Date.now(), ...vista }; });
          folhaTravessia();
        }), el('h3', { textContent: 'Já passou?' }), formMinutos());
      return;
    }
    const cancelar = botao('Cancelar travessia', 'cheia', () => {
      fechar();
      alterar('Travessia cancelada', () => { dados.emCurso = null; });
    });
    if (Date.now() - t.inicio > LIMITE_CRONOMETRO) {
      abrir('Esqueceu de finalizar?',
        el('p', { textContent: `${nomeSentido(t.sentido)}, ${MODOS[t.modo].toLowerCase()}, iniciada em ${dia(t.inicio)}, ${hora(t.inicio)}. Para não estragar a média, diga quanto levou ou cancele.` }),
        formMinutos(t), cancelar);
      return;
    }
    const tempo = el('div', { className: 'tempo' });
    const contar = () => {
      const s = Math.max(0, Math.floor((Date.now() - t.inicio) / 1000));
      tempo.textContent = [s / 3600, (s / 60) % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
    };
    contar();
    abrir('Travessia em andamento',
      el('p', { textContent: `${nomeSentido(t.sentido)}, ${MODOS[t.modo].toLowerCase()}, desde ${hora(t.inicio)}.` }), tempo,
      botao('Atravessei', 'cheia principal', () => {
        const fim = Date.now();
        if (fim - t.inicio > LIMITE_CRONOMETRO) { folhaTravessia(); return; }
        fechar();
        alterar(`Travessia registrada: ${duracao(fim - t.inicio)}`, () => {
          dados.travessias.push({ ...t, fim });
          dados.emCurso = null;
        });
      }),
      cancelar);
    relogioFolha = setInterval(contar, 1000);
  }

  function folhaHorarios() {
    const minhas = dados.travessias.filter(t => t.sentido === vista.sentido && t.modo === vista.modo);
    const intro = el('p', { textContent: `Tempo médio das suas travessias, ${nomeSentido(vista.sentido)}, ${MODOS[vista.modo].toLowerCase()}, pela hora de entrada na fila.` });
    if (!minhas.length) {
      abrir('Horários', intro, el('p', { textContent: 'Ainda não há travessias registradas neste sentido e modo.' }),
        botao('Registrar travessia', 'cheia principal', folhaTravessia));
      return;
    }
    const faixas = {};
    minhas.forEach(t => {
      const h = Math.floor(new Date(t.inicio).getHours() / 2) * 2;
      (faixas[h] ||= []).push(t.fim - t.inicio);
    });
    const medias = Object.entries(faixas).map(([h, l]) => [+h, l.reduce((a, b) => a + b, 0) / l.length]).sort((a, b) => a[0] - b[0]);
    const maior = Math.max(...medias.map(m => m[1]));
    const barras = medias.map(([h, media]) => {
      const barra = el('i');
      barra.style.width = Math.max(6, (media / maior) * 100) + '%';
      return el('div', { className: 'faixa' }, el('span', { textContent: `${h}h às ${h + 2}h` }), el('span', {}, barra), el('b', { textContent: duracao(media) }));
    });
    const ultimas = el('ul', { className: 'registros' }, ...minhas.slice(-10).reverse().map(t =>
      el('li', {}, el('span', { textContent: `${dia(t.inicio)}, ${hora(t.inicio)} às ${hora(t.fim)}` }), el('b', { textContent: duracao(t.fim - t.inicio) }))));
    abrir('Horários', intro, ...barras, el('h3', { textContent: 'Últimas travessias' }), ultimas);
  }

  /* ---------- Modo de teste (tirar antes de juntar ao main) ---------- */

  let ficticios = 0;
  const gente = (cor, minutos) => minutos.forEach(m => votar('ponte', 'cor', cor, `teste-${Date.now()}-${++ficticios}`, agora() - m * MINUTO));
  const adiantar = minutos => {
    fechar();
    adianto += minutos * MINUTO;
    desenhar();
    avisar(`Faz de conta que são ${hora(agora())}`, false);
  };
  // Como se tivesse chegado do servidor: com aviso e som.
  const deFora = mudar => () => {
    fechar();
    verificarAlertas(false);
    mudar();
    salvar();
    verificarAlertas(true);
    desenhar();
  };
  const pedemAqui = n => { for (let i = 0; i < n; i++) votar('pedido', 'pedido', 'sim', `teste-${Date.now()}-${++ficticios}`); };
  function folhaTeste() {
    abrir('Testar', el('p', { textContent: `No app são ${hora(agora())}. As marcações ficam só neste aparelho; as outras pessoas são inventadas.` }),
      el('div', { className: 'lista' },
        botao('3 pessoas pedem atualização', '', deFora(() => pedemAqui(3))),
        botao('Alguém responde: lento na ponte', '', deFora(() => gente('amarelo', [0]))),
        botao('Passar 35 minutos', '', () => adiantar(35)),
        botao('Passar 3 horas', '', () => adiantar(180)),
        botao('3 pessoas marcam a ponte: fluindo', '', () => { fechar(); alterar('3 pessoas marcaram: fluindo', () => gente('verde', [0, 0, 0])); }),
        botao('Pessoas discordam sobre a ponte', '', () => {
          fechar();
          alterar('4 marcaram parado e 3 fluindo', () => {
            dados.votos = dados.votos.filter(v => v.k !== chave('ponte') || v.tipo !== 'cor');
            gente('vermelho', [9, 7, 4, 2]);
            gente('verde', [6, 3, 1]);
          });
        }),
        botao('Recomeçar o teste', '', () => {
          fechar();
          adianto = 0;
          desfeitos = [];
          dados.votos = [];
          salvar();
          desenhar();
          avisar('Teste recomeçado na hora certa', false);
        })));
  }

  const folhaConexaoViva = () => {};
  function folhaConexao() {
    const gente = presentes ? [
      el('p', {}, el('b', { textContent: `${pessoas(presentes.marcaram)} ${presentes.marcaram === 1 ? 'marcou' : 'marcaram'} na última hora.` }), ' Vale trânsito, fila ou fiscalização, nos dois sentidos. Cada celular conta uma vez só.'),
      el('p', {}, el('b', { textContent: presentes.agora === 1 ? 'Só você no app agora.' : `${pessoas(presentes.agora)} no app agora.` }), ' São os celulares com o app aberto na tela, contando com o seu.'),
    ] : [];
    abrir(ligado ? 'Ao vivo' : 'Sem conexão', ...gente, el('p', { textContent: ligado
      ? 'O que você marca aparece para todos em alguns segundos. O app não pede nome nem login: só guarda a marcação, a hora e um código sorteado para o seu aparelho, que também serve para contar quem está com o app aberto, quem abriu em cada dia e quem instalou.'
      : 'Você está vendo as últimas marcações recebidas. O que você marcar agora será enviado quando a internet voltar, com o app aberto.' }));
    folhaViva = folhaConexaoViva;
  }

  /* ---------- Instalação ---------- */

  let convite = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; });
  // O painel conta quantos instalaram (servidor/013). Avisa uma vez por aparelho; se falhar, tenta de novo na próxima vez que abrir pelo ícone.
  const CHAVE_INSTALOU = 'ponte-ao-vivo:instalou';
  async function contarInstalacao() {
    $('instalar').hidden = true;
    if (!COMPARTILHA) return;
    try {
      if (localStorage.getItem(CHAVE_INSTALOU) === aparelho) return;
      await chamar('instalou', {});
      localStorage.setItem(CHAVE_INSTALOU, aparelho);
    } catch { /* fica para a próxima vez */ }
  }
  addEventListener('appinstalled', contarInstalacao);
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) contarInstalacao();

  $('instalar').addEventListener('click', () => {
    if (convite) {
      convite.prompt();
      convite = null;
      return;
    }
    abrir('Instalar app',
      el('p', { textContent: 'Android (Chrome): abra o menu ⋮ do navegador e toque em "Adicionar à tela inicial".' }),
      el('p', { textContent: 'iPhone (Safari): toque em Compartilhar e depois em "Adicionar à Tela de Início".' }));
  });

  /* ---------- Ligações ---------- */

  $('sentido').addEventListener('click', () => { vista.sentido = vista.sentido === 'foz' ? 'cde' : 'foz'; salvar(); desenhar(); });
  document.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => { vista.modo = b.dataset.modo; salvar(); desenhar(); }));
  $('marcar').addEventListener('click', () => (pedidosDosOutros().length ? responderPedido() : folhaMarcar()));
  $('pedir').addEventListener('click', tocarPedido);
  $('sino').addEventListener('click', () => folhaAvisos());
  $('antes').addEventListener('click', folhaAntes);
  $('frase').addEventListener('click', folhaResumo);
  $('menu').addEventListener('click', folhaMenu);
  $('desfazer').addEventListener('click', desfazer);
  $('aviso-texto').addEventListener('click', () => { $('aviso').hidden = true; }); // libera a linha do histórico, que fica atrás
  $('som').addEventListener('click', trocarSom);
  $('pausa').addEventListener('click', () => { parado = !parado; mostrarPausa(); });
  $('teste').addEventListener('click', COMPARTILHA ? folhaConexao : folhaTeste);
  $('fechar').addEventListener('click', fechar);
  // O segundo toque de um toque duplo cairia num botão que acabou de aparecer embaixo do dedo.
  addEventListener('click', e => {
    const agoraMs = performance.now();
    const antes = ultimoClique;
    ultimoClique = { t: agoraMs, x: e.clientX, y: e.clientY };
    if (!e.detail || !$('folha').open) return; // teclado e leitor de tela passam
    const repetido = antes && agoraMs - antes.t < 450 && agoraMs - abriuEm < 450 && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < 40;
    // Fechar vale sempre: com muita gente marcando, o cartão muda a toda hora e o ✕ parecia travado.
    const fechando = e.target === $('folha') || e.target.closest('#fechar');
    // O cartão mudou sozinho na hora do toque: só vale se embaixo do dedo continua o mesmo botão.
    const era = botoesDeAntes.find(([q]) => e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom)?.[1];
    const trocou = agoraMs - mudouSozinha < 350 && !fechando && era !== e.target.closest('button')?.textContent;
    if (repetido || trocou) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  $('folha').addEventListener('click', e => {
    if (e.target !== $('folha')) return;
    const r = $('folha').getBoundingClientRect(); // a margem branca do cartão não é "fora"
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar();
  });
  $('folha').addEventListener('close', () => {
    document.querySelector('.luz.alvo')?.classList.remove('alvo');
    clearInterval(relogioFolha);
    folhaViva = null;
    // O aviso com "Desfazer" ficou atrás do cartão: mostra de novo.
    if (mudouNoCartao && desfeitos.length) avisar(desfeitos.at(-1).texto, true);
    mudouNoCartao = false;
  });
  window.speechSynthesis?.getVoices(); // o Android carrega a lista de vozes só depois do primeiro pedido

  mostrarPausa();
  mostrarSom();
  desenhar();
  try { if (localStorage.getItem(CHAVE_ENCERRADO)) mostrarEncerrado(true); } catch { /* o servidor diz */ }
  new ResizeObserver(desenharVeiculos).observe(document.querySelector('.mapa'));
  // Busca a cada 10 s nos 2 minutos depois de abrir ou tocar, e a cada 30 s depois, para poupar internet e servidor.
  const atualizar = () => { if (!document.hidden) { desenhar(); if (!relogioPendente()) sincronizar(); } };
  setInterval(() => {
    if (Math.abs(Date.now() - presencaEm) >= CADA_PRESENCA - 500) marcarPresenca();
    const espera = encerrado ? MINUTO : Date.now() - ultimoToque < 2 * MINUTO ? 10000 : 30000;
    if (Math.abs(Date.now() - ultimaBusca) >= espera - 500) atualizar();
  }, 10000);
  addEventListener('pointerdown', () => { ultimoToque = Date.now(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sairDaPresenca(); else marcarPresenca();
    if (!document.hidden) {
      ultimoToque = Date.now();
      atualizarSino();
      reler();
      atualizar();
      conferirPerto();
    } else if (COMPARTILHA && relogioPendente()) {
      // Saiu do app antes dos 5 s de desfazer: envia já.
      clearTimeout(relogioEnvio);
      relogioEnvio = null;
      // Repete depois do envio que já estava a caminho, para o valor antigo não chegar por último.
      const antes = envioAtual;
      enviar().catch(() => {}).then(() => antes).catch(() => {}).then(enviar).catch(() => {}); // sem internet, vai na próxima vez que abrir
    }
  });
  addEventListener('online', () => { atualizar(); marcarPresenca(); });
  marcarPresenca();
  addEventListener('storage', e => { if (e.key === CHAVE) reler(); });
  const [tipoAviso, telaAviso] = location.hash.slice(1).split('=');
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (telaAviso) receberAviso(tipoAviso, telaAviso); else sincronizar();
  navigator.serviceWorker?.addEventListener('message', e => {
    if (e.data?.chegou) { atualizarSino(); sincronizar(); } else if (e.data?.aviso && !e.data.tela) folhaAvisos();
    else receberAviso(e.data?.aviso, e.data?.tela);
  });
  atualizarSino();
  conferirPerto();
  setInterval(conferirPerto, MINUTO);
  if (tipoAviso === 'avisos') folhaAvisos();
  // Veio do endereço antigo (chegada.js): avisos e instalação não passam de um endereço para o outro.
  else if (!telaAviso && self.chegada && (self.chegada.avisos || self.chegada.instalado)) {
    abrir('O app mudou de endereço',
      el('p', { textContent: 'Suas marcações e opções vieram junto.' }),
      ...(self.chegada.instalado ? [el('p', { textContent: 'Instale de novo e apague o ícone antigo.' }), botao('Instalar app', 'cheia', () => $('instalar').click())] : []),
      ...(self.chegada.avisos && PODE_AVISAR ? [el('p', { textContent: 'Para continuar recebendo avisos com o app fechado, ligue as notificações de novo.' }), botao('Ligar notificações', 'cheia principal', () => trocarAvisos('pedidos'))] : []));
  }
  else if (tipoAviso === 'ver-encerrado') cobrir(true, true); // recados.html mostra a quem cuida do app a tela que os outros veem
  // O navegador pode trocar o endereço de entrega: confirma a inscrição a cada abertura.
  if (avisosLigados()) inscrever(avisos).catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
