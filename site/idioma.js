// O app é escrito em português; aqui cada frase pronta vira espanhol na hora de mostrar ou falar.
// Usado pela página e pelo sw.js, que traduz as notificações no próprio aparelho: o servidor manda tudo em português.
// Frases montadas em pedaços são traduzidas pedaço a pedaço, sempre pelo mais comprido. Texto novo no app: acrescentar aqui.
self.idioma = (() => {
  'use strict';
  const CHAVE = 'ponte-ao-vivo:idioma';
  const LUGAR = 'avisos-ponte'; // o mesmo cache dos avisos: o sw.js não lê o localStorage
  const ENDERECO = new URL('idioma.json', self.registration?.scope || location.href).href;

  const ES = {
    // Nomes
    'Ponte ao Vivo': 'Ponte ao Vivo', 'Ponte da Amizade': 'Puente de la Amistad', 'Rio Paraná': 'Río Paraná', 'Foz do Iguaçu': 'Foz do Iguaçu', 'Ciudad del Este': 'Ciudad del Este',
    'Carro': 'Auto', 'Moto': 'Moto', 'Motos': 'Motos', 'A pé': 'A pie', 'Ponte': 'Puente', 'Acesso': 'Acceso', 'Livre': 'Libre', 'Entrada da ponte': 'Entrada del puente', 'Esquerda': 'Izquierda', 'Direita': 'Derecha', 'Passarela': 'Pasarela',
    'na ponte': 'en el puente', 'no acesso': 'en el acceso', 'na entrada da ponte': 'en la entrada del puente', 'na faixa da esquerda': 'en el carril izquierdo', 'na faixa da direita': 'en el carril derecho', 'na faixa das motos': 'en el carril de motos', 'na passarela': 'en la pasarela',
    // Situação
    'Fluindo': 'Fluido', 'Lento': 'Lento', 'Parado': 'Parado', 'Sem relato': 'Sin datos', 'Sem relato agora': 'Sin datos ahora', 'só fiscalização': 'solo controles', 'buscando…': 'buscando…',
    'Trânsito': 'Tránsito', 'Trânsito sem relato': 'Sin datos del tránsito', 'liberado': 'liberado', 'Fila': 'Fila', 'fila de': 'fila de', 'sem fila': 'sin fila', 'sem fiscalização': 'sin controles', 'fiscalização no local': 'controles en el lugar',
    'hora': 'hora', 'horas': 'horas', 'minutos': 'minutos', 'ou mais': 'o más', 'Agora': 'Ahora', 'há': 'hace', 'às': 'a las', 'em': 'el', 'e': 'y', 'pessoa': 'persona', 'pessoas': 'personas', 'e mais': 'y',
    'pelas marcações mais novas': 'según las marcas más nuevas', 'Nos últimos 20 min': 'En los últimos 20 min', 'pode ter mudado': 'pudo cambiar', 'Último': 'Último', '1 disse que saiu': '1 dijo que se fue', 'fiscalização marcada por': 'controles marcados por', 'opiniões divididas com': 'opiniones divididas con',
    'também': 'también', 'Os outros também': 'Los otros también', 'Em todos os pontos': 'En todos los puntos', 'Ninguém marcou na última hora': 'Nadie marcó en la última hora', 'Buscando informações…': 'Buscando información…', 'Sem conexão com a internet': 'Sin conexión a internet', 'Toque numa luz e conte como está': 'Toque una luz y cuente cómo está', 'Tocar para ver todos os caminhos': 'Tocar para ver todos los caminos',
    // Fiscalização nas faixas
    'Fiscalização, não sei qual': 'Controles, no sé cuál', '1 disse que está livre': '1 dijo que está libre', 'você avisou que está livre. Falta mais 1 pessoa': 'usted avisó que está libre. Falta 1 persona más', 'Você avisou que está livre. O alerta some quando mais 1 pessoa confirmar.': 'Usted avisó que está libre. La alerta desaparece cuando 1 persona más lo confirme.', 'Tirar o que marquei': 'Quitar lo que marqué',
    'No Acesso, marque o trânsito e a fila. Nas faixas, marque a fiscalização ou, se não houver, Livre.': 'En Acceso, marque el tránsito y la fila. En los carriles, marque los controles o, si no hay, Libre.', 'Mostra o trânsito no acesso de cada caminho. Toque para abrir no mapa.': 'Muestra el tránsito en el acceso de cada camino. Toque para abrirlo en el mapa.', 'Ninguém marcou o trânsito desta tela na última hora. Marque o Acesso e tente de novo.': 'Nadie marcó el tránsito de esta pantalla en la última hora. Marque el Acceso e intente de nuevo.',
    // Botões da tela
    'Instalar': 'Instalar', 'Instalar app': 'Instalar la app', 'Marcar': 'Marcar', 'Desfazer': 'Deshacer', 'Pedir atualização': 'Pedir actualización', 'pede atualização': 'pide actualización', 'pedem atualização': 'piden actualización', 'Pedir': 'Pedir', 'Pedido': 'Pedido', 'Responder': 'Responder', 'Pedir e responder': 'Pedir y responder', 'até': 'hasta', 'Ao vivo': 'En vivo', 'Conectando…': 'Conectando…', 'Sem conexão': 'Sin conexión', 'Mais opções': 'Más opciones', 'Fechar': 'Cerrar', 'Marcações': 'Marcas',
    'Como você vai atravessar': 'Cómo va a cruzar', 'Pausar animação': 'Pausar animación', 'Continuar animação': 'Continuar animación', 'Sentido': 'Sentido', 'Tocar para inverter': 'Tocar para invertir', 'Tocar para ver e marcar': 'Tocar para ver y marcar', 'Tocar para ver tudo': 'Tocar para ver todo',
    'Sons ligados': 'Sonidos activados', 'Sons desligados': 'Sonidos desactivados', 'Tocar para silenciar': 'Tocar para silenciar', 'Tocar para ligar': 'Tocar para activar', 'Há pedido de atualização no outro sentido': 'Hay un pedido de actualización en el otro sentido', 'há pedido de atualização': 'hay un pedido de actualización',
    'Use apenas como passageiro ou com segurança, fora do trânsito.': 'Úsela solo como pasajero o en un lugar seguro, fuera del tránsito.',
    // Avisos
    'Vale até': 'Vale hasta', 'As marcações mais novas dizem': 'Las marcas más nuevas dicen', 'Você respondeu a': 'Usted respondió a', 'Desfeito. Voltou como estava antes': 'Deshecho. Volvió a como estaba antes', 'Atenção!': '¡Atención!',
    'você avisou que saiu. Falta mais 1 pessoa': 'usted avisó que se fue. Falta 1 persona más', 'sua marcação foi tirada': 'se quitó su marca', 'sua fila foi tirada': 'se quitó su fila', 'sua marcação de fiscalização foi tirada': 'se quitó su marca de controles', 'suas marcações foram tiradas': 'se quitaron sus marcas',
    'Pedido feito': 'Pedido hecho', 'ou até alguém marcar': 'o hasta que alguien marque', 'Pedido cancelado': 'Pedido cancelado', 'Responderam seu pedido': 'Respondieron su pedido', 'Estão pedindo atualização': 'Están pidiendo actualización',
    'Ninguém respondeu seu pedido. Se quiser, peça de novo.': 'Nadie respondió su pedido. Si quiere, pida de nuevo.', 'Ninguém respondeu seu pedido': 'Nadie respondió su pedido', 'Você pediu atualização': 'Usted pidió actualización', 'Esse pedido já foi respondido ou venceu.': 'Ese pedido ya fue respondido o venció.',
    'Você não tem marcações nesta tela': 'Usted no tiene marcas en esta pantalla', 'Suas marcações desta tela foram limpas': 'Se borraron sus marcas de esta pantalla',
    // Cartão da luz e fila
    'Marcou sem querer? Toque de novo para tirar.': '¿Marcó sin querer? Toque de nuevo para quitar.', 'Você avisou que a fiscalização saiu. O alerta some quando mais 1 pessoa confirmar.': 'Usted avisó que los controles terminaron. La alerta desaparece cuando 1 persona más lo confirme.', 'Tirar tudo que marquei': 'Quitar mis marcas', 'Fiscalização saiu': 'Controles terminados', 'Pronto': 'Listo',
    'Onde você quer marcar?': '¿Dónde quiere marcar?',
    'Marque só a fiscalização na ponte ou na aduana que deixa a fila mais lenta. Não use para avisar de blitz.': 'Marque solo los controles en el puente o en la aduana que hacen más lenta la fila. No lo use para avisar de controles de ruta.', 'PRF': 'PRF', 'Receita': 'Receita', 'Contran': 'Contran',
    // Pedido
    'O que você quer saber?': '¿Qué quiere saber?', 'Fiscalização': 'Controles', 'Atualização': 'Actualización', 'Fiscalização segura a fila?': '¿Los controles traban la fila?', 'fiscalização segurando a fila': 'los controles traban la fila', 'fiscalização não segura a fila': 'los controles no traban la fila',
    'Como está a ponte?': '¿Cómo está el puente?', 'Como está o acesso?': '¿Cómo está el acceso?', 'Como está a entrada da ponte?': '¿Cómo está la entrada del puente?', 'Como está a esquerda?': '¿Cómo está la izquierda?', 'Como está a direita?': '¿Cómo está la derecha?', 'Como está a faixa das motos?': '¿Cómo está el carril de motos?', 'Como está a passarela?': '¿Cómo está la pasarela?',
    'Sim': 'Sí', 'Não': 'No', 'Não responda dirigindo': 'No responda manejando', 'Responder a': 'Responder a', 'ou até alguém responder': 'o hasta que alguien responda', 'Toque para responder.': 'Toque para responder.',
    'Seu pedido está ativo': 'Su pedido está activo', 'Seu pedido está ativo, até': 'Su pedido está activo, hasta', 'esperando, com você': 'esperando, con usted', 'Só você pediu até agora': 'Solo usted pidió hasta ahora', 'Quem está com o app aberto vê o pedido, e você recebe um aviso quando alguém marcar.': 'Quien tiene la app abierta ve el pedido, y usted recibe un aviso cuando alguien marque.', 'Cancelar meu pedido': 'Cancelar mi pedido',
    'Também quero saber': 'Yo también quiero saber', 'Agora não': 'Ahora no', 'Está vendo a ponte? Toque em como está agora.': '¿Está viendo el puente? Toque cómo está ahora.', 'Como está a ponte agora?': '¿Cómo está el puente ahora?', 'Confira o sentido e toque no que está vendo.': 'Revise el sentido y toque lo que está viendo.',
    // Menu
    'Travessia em andamento': 'Cruce en curso', 'Registrar travessia': 'Registrar cruce', 'Horários': 'Horarios', 'Resumo da ponte': 'Resumen del puente', 'Câmeras ao vivo': 'Cámaras en vivo', 'Sons de alerta': 'Sonidos de alerta', 'Notificações': 'Notificaciones', 'nova': 'nueva', 'novas': 'nuevas', 'Enviar no WhatsApp': 'Enviar por WhatsApp', 'Desfazer última marcação': 'Deshacer la última marca', 'Como ler as luzes': 'Cómo leer las luces', 'Limpar minhas marcações desta tela': 'Borrar mis marcas de esta pantalla',
    'Mostra o ponto mais travado de cada caminho. Toque para abrir no mapa.': 'Muestra el punto más trabado de cada camino. Toque para abrir en el mapa.', 'As imagens são de outros sites e podem sair do ar.': 'Las imágenes son de otros sitios y pueden dejar de funcionar.', 'Portal da Cidade': 'Portal da Cidade', 'Montecarlo Group': 'Montecarlo Group',
    'Ninguém marcou esta tela na última hora. Marque como está a ponte e tente de novo.': 'Nadie marcó esta pantalla en la última hora. Marque cómo está el puente e intente de nuevo.', 'Escolher a conversa': 'Elegir la conversación',
    // Feedback
    'Enviar feedback': 'Enviar comentarios', 'O app está em teste, e a sua opinião ajuda a melhorar.': 'La app está en prueba, y su opinión ayuda a mejorarla.', 'O que deu certo, o que deu errado ou o que falta?': '¿Qué funcionó, qué falló o qué falta?', 'Enviar': 'Enviar', 'Enviando…': 'Enviando…',
    'Só quem cuida do app lê. Não pedimos seu nome: vão junto o caminho aberto na tela, o tamanho da tela e o tipo de celular e navegador.': 'Solo lo lee quien cuida la app. No pedimos su nombre: también se envían el camino abierto en la pantalla, el tamaño de la pantalla y el tipo de celular y navegador.',
    'Obrigado!': '¡Gracias!', 'Seu feedback foi enviado e ajuda a melhorar o app.': 'Sus comentarios fueron enviados y ayudan a mejorar la app.', 'Seu feedback foi enviado': 'Sus comentarios fueron enviados', 'Muitos recados agora. Seu texto ficou guardado aqui: tente mais tarde.': 'Hay muchos mensajes ahora. Su texto quedó guardado aquí: intente más tarde.', 'Não foi enviado. Seu texto ficou guardado aqui: confira a internet e tente de novo.': 'No se envió. Su texto quedó guardado aquí: revise la internet e intente de nuevo.',
    // Histórico
    'O que aconteceu antes': 'Qué pasó antes', 'depois': 'después', 'Sem relatos nas últimas': 'Sin datos en las últimas', 'Histórico indisponível agora': 'Historial no disponible ahora', 'Buscando o histórico…': 'Buscando el historial…', 'Últimas': 'Últimas', 'sem relato na última hora': 'sin datos en la última hora', 'Disseram que a fiscalização saiu': 'Dijeron que los controles terminaron', 'Ninguém marcou este caminho nesse tempo.': 'Nadie marcó este camino en ese tiempo.', 'Não foi possível buscar o histórico agora. Confira a internet.': 'No se pudo buscar el historial ahora. Revise la internet.',
    // Como ler as luzes
    'Cor forte': 'Color fuerte', 'Cor fraca': 'Color débil', 'Cinza': 'Gris', 'Alguém marcou nos últimos': 'Alguien marcó en los últimos', 'Marcado há mais de': 'Marcado hace más de', 'Pode já ter mudado.': 'Puede haber cambiado.', 'Ninguém marcou na última hora.': 'Nadie marcó en la última hora.',
    'O anel em volta da luz vai se esvaziando até a marcação sumir. Uma segunda luz pequena no canto avisa que há opiniões diferentes.': 'El anillo alrededor de la luz se va vaciando hasta que la marca desaparece. Una segunda luz pequeña en la esquina avisa que hay opiniones diferentes.', 'A mão embaixo do mapa pede atualização a quem está com o app aberto. O pedido vale': 'La mano debajo del mapa pide actualización a quien tiene la app abierta. El pedido vale', 'Uma bolinha lilás no sentido, na moto, no carro ou no a pé mostra que há pedido ali.': 'Un punto lila en el sentido, en la moto, en el auto o en el peatón muestra que hay un pedido allí.',
    // Sons
    'Tocam quando outra pessoa muda algo na tela que você está vendo ou pede atualização, com o app aberto e a tela acesa. A voz fala só de trânsito parado e fiscalização; o resto é bipe.': 'Suenan cuando otra persona cambia algo en la pantalla que usted está viendo o pide actualización, con la app abierta y la pantalla encendida. La voz habla solo de tránsito parado y controles; el resto son bips.', 'Bipes e voz': 'Bips y voz', 'Só bipes': 'Solo bips', 'Toque para ouvir': 'Toque para escuchar', 'Perto da ponte': 'Cerca del puente', 'Sua marcação': 'Su marca', 'Trânsito parou': 'Tránsito parado', 'Trânsito liberou': 'Tránsito liberado', 'Pedido de atualização': 'Pedido de actualización',
    'Lembrete perto da ponte': 'Recordatorio cerca del puente', 'Marcação feita': 'Marca hecha', 'Desfeito': 'Deshecho',
    // Notificações
    'O celular está bloqueando as notificações do app. Para liberar: segure o ícone do app (ou do Chrome), toque em Informações do app, Notificações, e permita. Depois volte aqui.': 'El celular está bloqueando las notificaciones de la app. Para permitirlas: mantenga presionado el ícono de la app (o de Chrome), toque Información de la app, Notificaciones, y permita. Después vuelva aquí.',
    'Notificações desligadas.': 'Notificaciones desactivadas.', 'Pronto! Em alguns segundos chega um aviso, para você ver como é.': '¡Listo! En unos segundos llega un aviso, para que vea cómo es.', 'Não deu certo agora. Confira a internet e tente de novo.': 'No funcionó ahora. Revise la internet e intente de nuevo.', 'Um momento…': 'Un momento…', 'Feche o app agora. O aviso de teste chega em uns 10 segundos.': 'Cierre la app ahora. El aviso de prueba llega en unos 10 segundos.', 'Espere uns segundos e tente de novo. Se não der, desligue e ligue as notificações.': 'Espere unos segundos e intente de nuevo. Si no funciona, desactive y active las notificaciones.',
    'Este navegador não recebe avisos com o app fechado. No Android, use o Chrome. No iPhone, coloque o app na tela inicial (Compartilhar, "Adicionar à Tela de Início") e abra por lá.': 'Este navegador no recibe avisos con la app cerrada. En Android, use Chrome. En iPhone, ponga la app en la pantalla de inicio (Compartir, "Agregar a inicio") y ábrala desde ahí.', 'Ligadas: o celular avisa quando alguém pede atualização e quando respondem você, mesmo com o app fechado.': 'Activadas: el celular avisa cuando alguien pide actualización y cuando le responden, aunque la app esté cerrada.', 'Ligadas só para as respostas aos seus pedidos. Para saber também quando alguém pede atualização, escolha "Pedidos e respostas".': 'Activadas solo para las respuestas a sus pedidos. Para saber también cuando alguien pide actualización, elija "Pedidos y respuestas".', 'Desligadas. Ligue para o celular avisar mesmo com o app fechado.': 'Desactivadas. Actívelas para que el celular avise aunque la app esté cerrada.',
    'Pedidos e respostas': 'Pedidos y respuestas', 'Só respostas': 'Solo respuestas', 'Mandar um teste': 'Mandar prueba', 'Desligar': 'Desactivar', 'Ligar notificações': 'Activar notificaciones', 'Lembrete perto da ponte: ligado': 'Recordatorio cerca del puente: activado', 'Ligar lembrete perto da ponte': 'Activar recordatorio cerca del puente', 'Funciona com o app aberto. Sua localização não sai do celular.': 'Funciona con la app abierta. Su ubicación no sale del celular.',
    'Últimos avisos': 'Últimos avisos', 'Nenhum aviso ainda. Aqui ficam os pedidos de atualização, as respostas e as mudanças no trânsito.': 'Ningún aviso todavía. Aquí quedan los pedidos de actualización, las respuestas y los cambios en el tránsito.', 'Limpar lista': 'Borrar la lista', 'Quer ser avisado?': '¿Quiere que le avisemos?', 'Seu pedido foi feito. Ligue as notificações para o celular avisar quando alguém responder, mesmo com o app fechado.': 'Su pedido fue hecho. Active las notificaciones para que el celular avise cuando alguien responda, aunque la app esté cerrada.',
    'Você está perto da ponte. Como está o trânsito?': 'Usted está cerca del puente. ¿Cómo está el tránsito?', 'Você está perto da ponte': 'Usted está cerca del puente', 'Toque para contar como está o trânsito.': 'Toque para contar cómo está el tránsito.', 'Lembrete desligado.': 'Recordatorio desactivado.', 'Um momento, conferindo a localização…': 'Un momento, revisando la ubicación…', 'Lembrete ligado. Você está a': 'Recordatorio activado. Usted está a', 'da ponte': 'del puente',
    'A localização está bloqueada para este app. Para liberar: segure o ícone do app (ou do Chrome), toque em Informações do app, Permissões, Localização, e permita. Depois volte aqui.': 'La ubicación está bloqueada para esta app. Para permitirla: mantenga presionado el ícono de la app (o de Chrome), toque Información de la app, Permisos, Ubicación, y permita. Después vuelva aquí.', 'Não consegui achar sua localização. Confira se ela está ligada no celular e tente de novo.': 'No pude encontrar su ubicación. Revise si está activada en el celular e intente de nuevo.',
    'Avisos ligados': 'Avisos activados', 'É assim que os pedidos e as respostas vão chegar.': 'Así van a llegar los pedidos y las respuestas.', 'Aviso de teste': 'Aviso de prueba', 'Deu certo! As notificações chegam com o app fechado.': '¡Funcionó! Las notificaciones llegan con la app cerrada.', 'Se você está vendo a ponte, toque para responder.': 'Si está viendo el puente, toque para responder.',
    // Teste encerrado
    'O teste beta terminou': 'La prueba beta terminó', 'Obrigado por participar!': '¡Gracias por participar!', 'Voltar ao app': 'Volver a la app',
    'O Ponte ao Vivo está fechado enquanto corrigimos os erros. Quando ele voltar, é só abrir de novo por aqui.': 'Ponte ao Vivo está cerrada mientras corregimos los errores. Cuando vuelva, solo tiene que abrirla de nuevo desde aquí.',
    // Mudança de endereço
    'O app mudou de endereço': 'La app cambió de dirección', 'Suas marcações e opções vieram junto.': 'Sus marcas y opciones vinieron con usted.', 'Instale de novo e apague o ícone antigo.': 'Instálela de nuevo y borre el ícono anterior.',
    'Para continuar recebendo avisos com o app fechado, ligue as notificações de novo.': 'Para seguir recibiendo avisos con la app cerrada, active las notificaciones de nuevo.',
    // Travessia e horários
    'Iniciar agora': 'Iniciar ahora', 'Inicie ao entrar na fila e finalize quando terminar. Pode fechar o app no meio.': 'Inicie al entrar en la fila y termine cuando haya cruzado. Puede cerrar la app mientras tanto.', 'Já passou?': '¿Ya cruzó?', 'Quantos minutos levou?': '¿Cuántos minutos tardó?', 'Salvar': 'Guardar', 'Travessia iniciada': 'Cruce iniciado', 'Travessia cancelada': 'Cruce cancelado', 'Travessia registrada': 'Cruce registrado', 'Cancelar travessia': 'Cancelar cruce', 'Atravessei': 'Ya crucé', 'desde': 'desde',
    'Esqueceu de finalizar?': '¿Olvidó terminar?', 'iniciada em': 'iniciado el', 'Para não estragar a média, diga quanto levou ou cancele.': 'Para no arruinar el promedio, diga cuánto tardó o cancele.', 'Tempo médio das suas travessias': 'Tiempo promedio de sus cruces', 'pela hora de entrada na fila': 'según la hora de entrada en la fila', 'Ainda não há travessias registradas neste sentido e modo.': 'Todavía no hay cruces registrados en este sentido y modo.', 'Últimas travessias': 'Últimos cruces',
    // Ao vivo e instalação
    'marcou na última hora.': 'marcó en la última hora.', 'marcaram na última hora.': 'marcaron en la última hora.', 'Vale trânsito, fila ou fiscalização, nos dois sentidos. Cada celular conta uma vez só.': 'Vale tránsito, fila o controles, en los dos sentidos. Cada celular cuenta una sola vez.', 'Só você no app agora.': 'Solo usted en la app ahora.', 'no app agora.': 'en la app ahora.', 'São os celulares com o app aberto na tela, contando com o seu.': 'Son los celulares con la app abierta en la pantalla, contando el suyo.',
    'O que você marca aparece para todos em alguns segundos. O app não pede nome nem login: só guarda a marcação, a hora e um código sorteado para o seu aparelho, que também serve para contar quem está com o app aberto, quem abriu em cada dia e quem instalou.': 'Lo que usted marca aparece para todos en unos segundos. La app no pide nombre ni cuenta: solo guarda la marca, la hora y un código al azar para su aparato, que también sirve para contar quién tiene la app abierta, quién la abrió cada día y quién la instaló.', 'Você está vendo as últimas marcações recebidas. O que você marcar agora será enviado quando a internet voltar, com o app aberto.': 'Está viendo las últimas marcas recibidas. Lo que marque ahora se enviará cuando vuelva la internet, con la app abierta.',
    'Android (Chrome): abra o menu ⋮ do navegador e toque em "Adicionar à tela inicial".': 'Android (Chrome): abra el menú ⋮ del navegador y toque "Agregar a la pantalla principal".', 'iPhone (Safari): toque em Compartilhar e depois em "Adicionar à Tela de Início".': 'iPhone (Safari): toque Compartir y después "Agregar a inicio".',
  };

  const minusculo = Object.fromEntries(Object.entries(ES).map(([pt, es]) => [pt.toLowerCase(), es]));
  const pedacos = Object.keys(minusculo).sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const BUSCA = new RegExp(`(?<![\\p{L}\\d])(?:${pedacos.join('|')})(?!\\p{L})`, 'giu');
  const paraEs = texto => texto.replace(BUSCA, achado => {
    const es = minusculo[achado.toLowerCase()];
    const inicio = achado[0];
    if (!/\p{L}/u.test(inicio)) return es;
    // Mantém maiúscula ou minúscula do original na primeira letra (depois de "¿" ou "¡", se houver).
    return es.replace(/\p{L}/u, l => (inicio === inicio.toLowerCase() ? l.toLowerCase() : l.toUpperCase()));
  });

  const doAparelho = () => (/^(es|gn)/i.test(self.navigator.language || '') ? 'es' : 'pt');
  const api = { atual: doAparelho(), paraEs };
  try { api.atual = localStorage.getItem(CHAVE) || api.atual; } catch { /* no sw.js, ou sem armazenamento */ }
  api.tr = texto => (api.atual === 'es' && typeof texto === 'string' ? paraEs(texto) : texto);
  // Deixa a escolha onde o sw.js consegue ler.
  api.guardar = async () => { try { await (await caches.open(LUGAR)).put(ENDERECO, new Response(JSON.stringify(api.atual))); } catch { /* sem cache não há notificação */ } };
  api.escolher = async novo => {
    try { localStorage.setItem(CHAVE, novo); } catch { /* vale só nesta visita */ }
    api.atual = novo;
    await api.guardar();
  };
  api.lerNoCache = async () => {
    try { const r = await (await caches.open(LUGAR)).match(ENDERECO); if (r) api.atual = await r.json(); } catch { /* fica o do aparelho */ }
    return api.atual;
  };
  // Os textos fixos do index.html.
  api.traduzirPagina = () => {
    if (api.atual !== 'es') return;
    document.documentElement.lang = 'es';
    document.querySelectorAll('.app, #folha').forEach(raiz => {
      const textos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      while (textos.nextNode()) if (textos.currentNode.data.trim()) textos.currentNode.data = paraEs(textos.currentNode.data);
      raiz.querySelectorAll('[aria-label]').forEach(e => e.setAttribute('aria-label', paraEs(e.getAttribute('aria-label'))));
    });
  };
  return api;
})();
