# Infra

Infra é tudo que faz os sistemas ficarem de pé: os servidores onde o aplicativo roda, o banco onde os dados moram, os endereços na internet e os e-mails que o sistema envia. Ninguém do hospital abre uma tela de Infra; o sinal de que ela está bem é o resto funcionando.

Ela é um Produto da aba Tecnologia para que problema de disponibilidade, de acesso e de endereço tenha onde ser registrado, em vez de virar Demanda do módulo que por acaso estava aberto na hora.

## Onde as coisas rodam

O aplicativo do hospital roda num servidor alugado, com um painel que a Vitta usa para subir versão nova, ver o que está no ar e reiniciar quando precisa.

O banco de dados e o login dos usuários rodam no mesmo servidor, instalados e mantidos pela Vitta, e não contratados como serviço pronto de um fornecedor. A escolha foi deliberada, por causa do tipo de dado que o hospital guarda, e ela tem um preço: cópia de segurança, atualização e monitoramento são responsabilidade da Vitta, sem contrato de terceiro por trás para acionar.

## O que depende de empresa de fora

Algumas partes dependem de fornecedores, e isso importa quando alguma coisa para:

- **Assinatura digital** das atas e dos POPs, na ClickSign.
- **Envio de e-mail.** Todo e-mail do sistema sai por um serviço de entrega de terceiros, com servidores fora do Brasil. Vale inclusive para os e-mails da Ouvidoria, e o que viaja neles é uma lista fechada de informações, decidida uma vez: no caso comum estão nela o resumo, o relato integral e o nome de quem manifestou; em caso anônimo vão o resumo e o relato integral, sem o nome; em caso sigiloso sai só a nota da ouvidoria.
- **Agenda online**, do lado da Ana e também do aplicativo: é dela que vem o espelho da agenda na tela de Dados do Atendimento.
- **Inteligência artificial.** Um serviço único de fora está atrás de tudo que o aplicativo escreve ou entende com inteligência artificial: a ata por transcrição, a conversa da ata guiada, o ditado por voz que vira texto, a elaboração do POP e o assistente desta aba. Quando ele para, essas funções param. O relatório da Ouvidoria é o caso à parte: os números são medidos pelo aplicativo e saem do mesmo jeito, e o que depende dele ali é só a seção de sugestões de ação corretiva da edição mensal, que sai com um aviso no lugar quando ela não vem. Fora essa lista, nenhuma parte do aplicativo depende dele.

O hospital não opera servidor de e-mail próprio, e não há intenção de operar.

## Subir uma versão nova

Uma mudança aprovada vira uma versão nova, que a Vitta sobe. Enquanto sobe, a aplicação reinicia: quem estiver com a tela aberta pode precisar recarregar a página, e nada do que já foi salvo se perde.

Endereço novo na internet e mudança de configuração sensível são ato humano, feitos à mão e conferidos, e não sobem junto com a versão.

## O que ela não faz

- Não é uma tela: não existe painel de Infra dentro do aplicativo para o hospital olhar.
- Não tem contrato de disponibilidade de terceiro por trás do banco. Quem responde é a Vitta.
- Não guarda conteúdo de paciente fora do que os módulos já guardam.

## O que já foi decidido

- O banco de dados e o login rodam no servidor alugado, instalados e mantidos pela Vitta, por causa do tipo de dado que o hospital guarda.
- Cópia de segurança, atualização e monitoramento do banco são responsabilidade da Vitta, sem contrato de terceiro por trás.
- Quem pode ver o quê é conferido pelo servidor do aplicativo a cada pedido, e a tela nunca fala direto com o banco de dados.
- Todo e-mail do sistema sai por um serviço de entrega de terceiros, com servidores fora do Brasil, e o hospital não vai operar servidor de e-mail próprio.
- O fornecedor da inteligência artificial que escreve texto no aplicativo guarda o que recebe por até 30 dias e não usa esse texto para treinar modelo.
- Nada que o aplicativo mostra ou gera leva travessão, nem o texto escrito pela inteligência artificial, que passa por uma limpeza antes de sair.
- Na tela, título, item de menu, botão, aba, nome de campo, cabeçalho de coluna e etiqueta de situação aparecem em caixa alta, enquanto frase, texto longo e o que a equipe digita aparecem com maiúscula e minúscula, e nada é gravado em maiúscula no banco.
- No celular, com o visual novo do hospital ligado, a barra de baixo tem até quatro destinos pelo cargo de quem entra (para quem tem Reuniões: Início, Pendências, Calendário e Reuniões) e o item Menu, que abre pela esquerda o menu completo, com a busca, as seções, Notificar incidente, Manual, Assistente e o cartão da pessoa; nada flutua sobre a barra, a barra do topo fica só com o sino, cada toque tem pelo menos 44 px, e enquanto o visual novo não é ligado a barra continua a de antes.
- No visual novo do hospital, ainda em conferência e desligado no endereço de uso, o menu lateral é azul-escuro com o logotipo branco e organizado em seções com título que recolhem (Meu trabalho, Reuniões e metas, Qualidade e segurança, Gestão e Administração, conforme o perfil, sem mudar quem vê cada item), o Super admin tem um menu só, com a Administração como seção, só o item da tela aberta fica branco, o clique num grupo leva à primeira tela dele, o menu rola sozinho até o item da tela aberta e, recolhido ou na tela de tablet deitado, fica com 76 px, só com os ícones e o nome na dica.
- No visual novo do hospital, ainda em conferência e desligado no endereço de uso, o Admin, a Secretaria e o Perfil seguem o design system: o menu e a tela dizem o mesmo nome, Usuários e acessos, sai de Configurações o seletor de tema, que não fazia nada, cada linha das tabelas e da fila tem um selo de situação, pintado pelo prazo quando o módulo tem prazo e cinza quando não tem, no celular os filtros ficam atrás do botão Filtros e nada rola de lado, e enquanto o visual novo não é ligado essas telas continuam como antes.
- No menu do visual novo, o botão Buscar, ou Ctrl K (Cmd K no Mac) em qualquer tela, troca a lista por um campo que acha as telas do menu da pessoa e os itens da fila dela, Enter abre o primeiro resultado e Esc volta ao menu.
- No menu do visual novo, Pendências, Rotinas, POPs, Ouvidoria e NSP mostram ao lado quanto espera a pessoa, pela mesma conta do Início, e o número de Pendências é o das atrasadas, em vermelho, que vai também na frente do título da aba do navegador.
- No pé do menu do visual novo ficam Notificar incidente, Manual, o botão de recolher, a versão do aplicativo e o cartão da pessoa, que abre Meu perfil, Configurações e Sair, e a barra do topo mostra o nome da tela, o sino e a data por extenso.
- No visual novo, toda tela aberta sem login tem a faixa azul com o logotipo branco, o nome da tela, a frase de apoio e o propósito em dourado, o cartão subindo sobre a faixa numa coluna de até 760 px e o rodapé "Hospital São Matheus, Bangu, Rio de Janeiro".
- No visual novo, a entrada no app diz Hospital Reuniões, pede E-mail e Senha no cartão "Entre no app", com Mostrar ao lado da senha, Esqueci minha senha à esquerda e Entrar à direita, e embaixo traz o cartão "Não trabalha no hospital?" com Falar com a Ouvidoria, Notificar um incidente, Acompanhar um protocolo e, com o canal aberto, Canal de Conduta.
- No visual novo, Esqueci minha senha usa o mesmo cartão, "Criar uma senha nova", com Voltar e Enviar o link.
- Mudança no banco de dados é aplicada à mão por uma pessoa da Vitta, antes da versão que depende dela.
- Endereço novo e configuração sensível são feitos à mão e conferidos, separados da subida de versão.

## O que costuma virar Demanda

- Aplicativo fora do ar, lento ou reiniciando sozinho (Defeito).
- E-mail do sistema que não chegou (Defeito; ajuda dizer para qual endereço, e quando era para ter chegado).
- Endereço novo, ambiente novo, acesso novo para alguém de fora (Novo).
- Dúvida sobre onde os dados moram, sobre cópia de segurança ou sobre privacidade (Informação ou Consultoria).
