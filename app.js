(() => {
  'use strict';

  const CHAVE = 'ponte-ao-vivo:v1';
  const CORES = ['verde', 'amarelo', 'vermelho'];
  const SIGNIFICADO = { nada: 'sem relato', verde: 'fluindo', amarelo: 'lento', vermelho: 'parado' };
  const MODOS = { carro: 'Carro', moto: 'Moto', pe: 'A pé' };
  const FILAS = [['30 min', '30m'], ['1 hora', '1h'], ['2 horas', '2h'], ['3 horas ou mais', '3h+']];
  const MAX_DESFAZER = 30;
  const LIMITE_CRONOMETRO = 6 * 3600000; // acima disso, a pessoa esqueceu de finalizar
  const CAMERAS = [
    ['https://foz.portaldacidade.com/cameras-ao-vivo', 'Portal da Cidade (Foz)'],
    ['https://montecarlogroup.com.py/camaras/pt/', 'Montecarlo Group (CDE)'],
  ];

  // A posição de cada ponto no mapa está no CSS (data-ponto).
  const COMUNS = [{ id: 'ponte', nome: 'Ponte' }, { id: 'acesso', nome: 'Acesso' }];
  const PONTOS = {
    carro: [{ id: 'esquerda', nome: 'Esquerda' }, { id: 'direita', nome: 'Direita' }, ...COMUNS],
    moto: [{ id: 'faixa', nome: 'Motos' }, ...COMUNS],
    pe: [{ id: 'passarela', nome: 'Passarela' }, ...COMUNS],
  };
  const CIDADES = { foz: ['b-br', 'Foz do Iguaçu'], cde: ['b-py', 'Ciudad del Este'] };

  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...filhos) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...filhos);
    return e;
  };
  const icone = nome => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + nome);
    s.append(u);
    return s;
  };
  const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const quandoFoi = t => (dia(t) === dia(Date.now()) ? hora(t) : `${dia(t)}, ${hora(t)}`);
  const duracao = ms => {
    const min = Math.max(1, Math.round(ms / 60000));
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
  };
  const nomeSentido = s => (s === 'foz' ? 'CDE → Foz' : 'Foz → CDE');

  /* ---------- Estado ---------- */

  // marcas["sentido/modo/ponto"] = { cor, quando, fila, policia }
  let dados = { marcas: {}, travessias: [], emCurso: null };
  let vista = { sentido: 'foz', modo: 'carro' };
  let desfeitos = [];

  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo && salvo.dados) {
      dados = { ...dados, ...salvo.dados };
      if (PONTOS[salvo.vista?.modo]) vista.modo = salvo.vista.modo;
      if (salvo.vista?.sentido === 'cde') vista.sentido = 'cde';
    }
  } catch { /* sem armazenamento: o app funciona só nesta visita */ }

  const salvar = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ dados, vista })); } catch { /* idem */ }
  };
  const pontos = () => PONTOS[vista.modo];
  const chave = (id, v = vista) => `${v.sentido}/${v.modo}/${id}`;
  const marca = (id, v = vista) => dados.marcas[chave(id, v)] || { cor: 'nada' };

  // Toda alteração passa por aqui, para que sempre possa ser desfeita.
  function alterar(texto, mudar) {
    desfeitos.push({ dados: JSON.stringify(dados), vista: { ...vista }, texto });
    if (desfeitos.length > MAX_DESFAZER) desfeitos.shift();
    mudar();
    salvar();
    desenhar();
    avisar(texto, true);
  }
  const mudarMarca = (id, mudanca) => {
    dados.marcas[chave(id)] = { ...marca(id), ...mudanca, quando: Date.now() };
  };

  function desfazer() {
    const anterior = desfeitos.pop();
    if (!anterior) return;
    dados = JSON.parse(anterior.dados);
    vista = anterior.vista;
    salvar();
    desenhar();
    avisar(`Desfeito: ${anterior.texto}`, desfeitos.length > 0);
  }

  let relogioAviso;
  function avisar(texto, comDesfazer) {
    $('aviso-texto').textContent = texto;
    $('desfazer').hidden = !comDesfazer;
    $('aviso').hidden = false;
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => { $('aviso').hidden = true; }, 7000);
  }

  /* ---------- Tela ---------- */

  function desenhar() {
    $('sentido-texto').textContent = nomeSentido(vista.sentido);
    $('sentido').setAttribute('aria-label', `Sentido ${nomeSentido(vista.sentido)}. Tocar para inverter`);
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
        b.addEventListener('click', () => trocarCor(p));
        return b;
      }));
    }
    pontos().forEach((p, i) => {
      const m = marca(p.id);
      const b = area.children[i];
      b.dataset.cor = m.cor;
      const cor = el('span', { className: 'cor' }, icone('i-' + m.cor));
      if (m.fila) cor.append(el('span', { className: 'selo f', textContent: m.fila }));
      if (m.policia) cor.append(el('span', { className: 'selo p' }, icone('i-policia')));
      const nome = el('span', { className: 'nome', textContent: p.nome });
      if (m.quando) nome.append(el('small', { textContent: hora(m.quando) }));
      b.replaceChildren(cor, nome);
      b.setAttribute('aria-label', `${p.nome}: ${SIGNIFICADO[m.cor]}` + (m.fila ? `, fila de ${m.fila}` : '') +
        (m.policia ? ', polícia no local' : '') + (m.quando ? `, marcado às ${hora(m.quando)}` : '') + '. Tocar para mudar a cor');
    });
    desenharVeiculos();
  }

  function trocarCor(p) {
    const cor = CORES[(CORES.indexOf(marca(p.id).cor) + 1) % CORES.length];
    alterar(`${p.nome}: ${SIGNIFICADO[cor]}`, () => mudarMarca(p.id, { cor }));
  }

  /* ---------- Veículos ---------- */

  // O movimento é do CSS; aqui só entram o tipo de veículo e a cor marcada na ponte.
  const TINTAS = ['#faf7e9', '#ffad56', '#75eecb', '#9ebaff'];
  let parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function desenharVeiculos() {
    const g = $('veiculos');
    const { cor } = marca('ponte');
    g.hidden = vista.modo === 'pe' || cor === 'nada';
    g.dataset.cor = cor;
    if (vista.modo !== 'pe' && g.dataset.modo !== vista.modo) {
      g.dataset.modo = vista.modo;
      g.replaceChildren(...TINTAS.map(tinta => {
        const s = icone('v-' + vista.modo);
        s.setAttribute('fill', tinta);
        return s;
      }));
    }
  }

  function mostrarPausa() {
    $('pausa').replaceChildren(icone(parado ? 'i-tocar' : 'i-pausa'));
    document.querySelector('.mapa').classList.toggle('pausado', parado);
    $('pausa').setAttribute('aria-label', parado ? 'Continuar animação' : 'Pausar animação');
  }

  /* ---------- Folhas ---------- */

  let relogioFolha;
  function abrir(titulo, ...conteudo) {
    clearInterval(relogioFolha);
    $('folha-titulo').textContent = titulo;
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
        [...caixa.children].forEach(o => o.setAttribute('aria-pressed', o === b));
        aoEscolher(valor);
      });
      caixa.append(b);
    });
    return caixa;
  }
  const botao = (texto, classe, acao) => {
    const b = el('button', { textContent: texto, className: classe });
    b.addEventListener('click', acao);
    return b;
  };

  function folhaFila() {
    let ponto = pontos().find(p => p.id === 'acesso');
    const tempos = el('div');
    const mostrarTempos = () => {
      const m = marca(ponto.id);
      const caixa = escolha(FILAS.map(([nome, curto]) => [curto, nome]), m.fila, fila => {
        fechar();
        alterar(`${ponto.nome}: fila de ${fila}`, () => mudarMarca(ponto.id, { fila, cor: fila === '30m' ? 'amarelo' : 'vermelho' }));
      });
      tempos.replaceChildren(caixa);
      if (m.fila) tempos.append(botao('Tirar a fila daqui', 'cheia', () => {
        fechar();
        alterar(`${ponto.nome}: sem fila`, () => mudarMarca(ponto.id, { fila: null, cor: 'verde' }));
      }));
    };
    mostrarTempos();
    abrir('Marcar fila', el('h3', { textContent: 'Onde?' }),
      escolha(pontos().map(p => [p, p.nome]), ponto, p => { ponto = p; mostrarTempos(); }),
      el('h3', { textContent: 'Quanto tempo de espera?' }), tempos);
  }

  function folhaPolicia() {
    abrir('Polícia', el('p', { textContent: 'Marque só a fiscalização na ponte ou na aduana que deixa a fila mais lenta. Não use para avisar de blitz.' }),
      el('p', { textContent: 'Toque no local para marcar. Toque de novo para tirar.' }),
      escolha(pontos().map(p => [p, p.nome + (marca(p.id).policia ? ' ✓' : '')]), null, p => {
        const policia = !marca(p.id).policia;
        fechar();
        alterar(policia ? `${p.nome}: polícia no local` : `${p.nome}: sem polícia`, () => mudarMarca(p.id, { policia }));
      }));
  }

  function folhaMenu() {
    const lista = el('div', { className: 'lista' },
      botao(dados.emCurso ? 'Travessia em andamento' : 'Registrar travessia', '', folhaTravessia),
      botao('Horários', '', folhaHorarios),
      botao('Resumo da ponte', '', folhaResumo),
      botao('Câmeras ao vivo', '', folhaCameras),
      botao('Enviar no WhatsApp', '', enviarWhatsApp),
      botao('Desfazer última marcação', '', () => { fechar(); desfazer(); }),
      botao('O que significam as cores', '', folhaCores),
      botao('Limpar marcações desta tela', '', () => {
        fechar();
        alterar('Marcações limpas', () => pontos().forEach(p => { delete dados.marcas[chave(p.id)]; }));
      }));
    [...lista.children].find(b => b.textContent.startsWith('Desfazer')).disabled = !desfeitos.length;
    abrir('Mais opções', lista);
  }

  // Situação geral de um sentido e modo: vale o ponto mais travado.
  function situacao(v) {
    const marcadas = PONTOS[v.modo].map(p => marca(p.id, v)).filter(m => m.cor !== 'nada');
    if (!marcadas.length) return { cor: 'nada' };
    const pior = marcadas.reduce((a, b) => (CORES.indexOf(b.cor) > CORES.indexOf(a.cor) ? b : a));
    const filas = FILAS.map(f => f[1]).filter(f => marcadas.some(m => m.fila === f));
    return { cor: pior.cor, quando: pior.quando, fila: filas.at(-1) };
  }

  function folhaResumo() {
    const blocos = ['cde', 'foz'].flatMap(sentido => [
      el('h3', { textContent: nomeSentido(sentido) }),
      el('div', { className: 'lista' }, ...Object.keys(MODOS).map(modo => {
        const s = situacao({ sentido, modo });
        const luz = icone('i-' + s.cor);
        luz.style.background = `var(--${s.cor})`;
        const b = el('button', { className: 'resumo' }, luz, el('b', { textContent: MODOS[modo] }),
          el('span', { textContent: SIGNIFICADO[s.cor] + (s.fila ? `, fila de ${s.fila}` : '') }),
          el('small', { textContent: s.quando ? quandoFoi(s.quando) : '' }));
        b.addEventListener('click', () => { vista = { sentido, modo }; salvar(); desenhar(); fechar(); });
        return b;
      })),
    ]);
    abrir('Resumo da ponte', el('p', { textContent: 'Mostra o ponto mais travado de cada caminho. Toque para abrir no mapa.' }), ...blocos);
  }

  function folhaCameras() {
    abrir('Câmeras ao vivo',
      el('p', { textContent: 'As imagens são de outros sites e podem sair do ar.' }),
      el('div', { className: 'lista' }, ...CAMERAS.map(([href, nome]) => el('a', { href, target: '_blank', rel: 'noopener', textContent: nome }))));
  }

  // A polícia fica de fora do texto de propósito: a mensagem fala só do trânsito.
  function textoWhatsApp() {
    const linhas = pontos().map(p => [p, marca(p.id)]).filter(([, m]) => m.cor !== 'nada')
      .map(([p, m]) => `• ${p.nome}: ${SIGNIFICADO[m.cor]}${m.fila ? `, fila de ${m.fila}` : ''} (${quandoFoi(m.quando)})`);
    return linhas.length && [`*Ponte da Amizade*, ${nomeSentido(vista.sentido)}, ${MODOS[vista.modo].toLowerCase()}`, ...linhas].join('\n');
  }

  function enviarWhatsApp() {
    const texto = textoWhatsApp();
    if (!texto) {
      abrir('Enviar no WhatsApp', el('p', { textContent: 'Ainda não há marcações nesta tela. Marque como está a ponte e tente de novo.' }));
      return;
    }
    abrir('Enviar no WhatsApp', el('p', { className: 'mensagem', textContent: texto }),
      el('a', { className: 'cheia principal', href: 'https://wa.me/?text=' + encodeURIComponent(texto), target: '_blank', rel: 'noopener', textContent: 'Escolher a conversa' }));
  }

  function folhaCores() {
    const texto = { nada: 'Cinza: sem relato', verde: 'Verde: trânsito fluindo', amarelo: 'Amarelo: lentidão', vermelho: 'Vermelho: trânsito parado' };
    abrir('Cores', ...Object.keys(texto).map(c => {
      const desenho = icone('i-' + c);
      desenho.style.background = `var(--${c})`;
      return el('div', { className: 'legenda' }, desenho, texto[c]);
    }), el('p', { textContent: 'Cada toque na luz passa para a próxima cor.' }));
  }

  // Com uma travessia esquecida, a entrada na fila já é conhecida; sem ela, conta de agora para trás.
  function formMinutos(aberta) {
    const campo = el('input', { type: 'number', min: 1, max: 1440, step: 1, required: true, inputMode: 'numeric', id: 'minutos' });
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
      abrir('Horários', intro, el('p', { textContent: 'Ainda não há travessias registradas neste sentido.' }),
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

  /* ---------- Instalação ---------- */

  let convite = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; });
  addEventListener('appinstalled', () => { $('instalar').hidden = true; });
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('instalar').hidden = true;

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
  $('fila').addEventListener('click', folhaFila);
  $('policia').addEventListener('click', folhaPolicia);
  $('menu').addEventListener('click', folhaMenu);
  $('desfazer').addEventListener('click', desfazer);
  $('pausa').addEventListener('click', () => { parado = !parado; mostrarPausa(); });
  $('simulacao').addEventListener('click', () => abrir('Simulação',
    el('p', { textContent: 'Os veículos são só uma animação. O que você marca fica salvo apenas neste aparelho; ainda não é compartilhado com outras pessoas.' })));
  $('fechar').addEventListener('click', fechar);
  $('folha').addEventListener('click', e => { if (e.target === $('folha')) fechar(); });
  $('folha').addEventListener('close', () => clearInterval(relogioFolha));

  mostrarPausa();
  desenhar();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
