---
modulo: seguranca-do-paciente
titulo: Segurança do Paciente
---

O módulo Segurança do Paciente é onde o Núcleo de Segurança do Paciente funciona dentro do aplicativo: quem faz parte dele, os documentos, as capacitações, a agenda regulatória, as reuniões e as notificações de incidente, da chegada à triagem.

Ele fica no menu da esquerda, em **NSP**, a sigla do Núcleo de Segurança do Paciente, com os itens **Visão geral**, **Reuniões** e **Núcleo**. Dentro de **Núcleo** ficam **Membros**, **Documentos**, **Capacitações** e **Agenda regulatória**.

No alto de cada tela do módulo fica o link **Núcleo de Segurança do Paciente**, com a seta de voltar, que leva à **Visão geral**. No caso aberto de uma notificação, o link é **Notificações** e volta para a lista. O link funciona também na tela aberta pelo link de um e-mail.

A Presidência do Núcleo e quem tem Acesso pleno fazem tudo o que esta página descreve, menos marcar o Responsável técnico, que é do Super admin. O membro com o Termo de Adesão assinado abre as telas e as atas; cadastrar, publicar e validar ficam com a Presidência e com quem tem Acesso pleno. Quem ainda não assinou o Termo vê o calendário e a agenda; nas outras telas aparece a faixa **Assine o Termo de Adesão para liberar este acesso**, com o botão **Abrir o Termo de Adesão**.

Notificar um incidente é para qualquer profissional, com ou sem login, e todo usuário logado vê o botão **Notificar incidente** no alto do grupo **NSP** do menu. Quem abre os casos (a Presidência, quem tem Acesso pleno e o membro com o Termo assinado) vê também o item **Notificações**. A triagem, o encaminhamento e a **Configuração** ficam com a Presidência e com quem tem Acesso pleno.

## Cadastrar um membro e acompanhar o Termo

1. No menu da esquerda, clique em **NSP**, depois em **Núcleo** e em **Membros**.
2. Clique em **Cadastrar membro**.
3. Em **Pessoa**, escolha a pessoa no cadastro. Escolha o **Papel**: Presidência, Suplente da Presidência ou Membro. Preencha a **Área**, o **Conselho**, o **Número do registro**, a **UF do registro** e as datas de **Início da vigência** e **Fim da vigência**.

   ![O cadastro de um membro novo](cadastrar-membro.png)

4. Clique em **Salvar cadastro**. O aplicativo gera um documento só, com o Termo de Adesão e o Regimento vigente, e manda por e-mail para a pessoa assinar. Se o envio falhar, um aviso amarelo no alto da tela diz o motivo.
5. Acompanhe na lista. A coluna **Estado** mostra onde cada membro está: Cadastrado, Documento gerado, Aguardando assinatura, Ativo, A vencer, Em carência, Vencido ou Encerrado. A coluna **Termo** mostra a data da assinatura, ou **Sem Termo**.

   ![A lista de membros do Núcleo, com o estado de cada um](membros.png)

6. Quando a pessoa assina, ela passa a **Ativo** sozinha, sem ninguém precisar liberar.
7. Se a assinatura demorar, clique no nome do membro para abrir a ficha dele. Na caixa **Termo de Adesão** há três botões. **Reconsultar status da assinatura** serve para quando a pessoa já assinou e a lista ainda não mudou. **Reenviar o Termo** manda o documento de novo, por exemplo depois de corrigir o e-mail, e o envio anterior deixa de valer. **Liberar sem assinatura** é para quando a assinatura eletrônica falha: pede uma justificativa, que fica no histórico com quem liberou e quando.

   ![A ficha de um membro com o Termo à espera da assinatura](termo-do-membro.png)

O aplicativo avisa sozinho, por e-mail. O membro recebe o aviso aos 3 e aos 7 dias sem assinar o Termo. Aos 14 dias, o aviso vai para ele e para a Presidência, e os dois são avisados também 60 e 30 dias antes do fim da vigência. Quando a carência de 30 dias acaba sem renovação, o aviso vai para a Presidência e para a Diretoria Executiva.

## Renovar ou encerrar uma participação

1. Em **Núcleo**, **Membros**, clique no nome do membro. A ficha abre embaixo da linha dele.
2. Para renovar, escolha a data em **Novo fim da vigência** e clique em **Renovar**. A renovação manda um Termo novo para a pessoa assinar. Mudar o **Papel** em **Editar** e clicar em **Salvar alterações** também manda um Termo novo.

   ![A ficha de um membro ativo, com Renovar e Encerrar participação](ficha-do-membro.png)

3. Para encerrar, escolha a data em **Encerrar em**, clique em **Encerrar participação** e depois em **Confirmar encerramento**.
4. A participação encerrada sai da lista e vai para **Histórico de participações encerradas**, no fim da tela. O **Histórico de mudanças**, na ficha, guarda cada alteração, com quem fez e quando.
5. Para saber quem compunha o Núcleo num dia passado, escolha a data em **Composição do Núcleo em**, no fim da tela. A lista mostra quem tinha participação vigente naquele dia, mesmo quem já saiu.

   ![A composição do Núcleo numa data passada](composicao-na-data.png)

Enquanto a pessoa não assina o Termo novo, ela continua no estado em que estava. Até 30 dias depois do fim da vigência, o membro fica **Em carência** e ainda conta para o quórum; depois disso, sem renovação, passa a **Vencido**.

## Publicar uma revisão do Regimento

1. Em **Núcleo**, clique em **Documentos**. Cada tipo de documento aparece com a versão **Vigente** em cima e as **Versões anteriores** embaixo.

   ![Os documentos do Núcleo, com a versão vigente de cada tipo](documentos.png)

2. Clique em **Publicar versão nova**.
3. Em **Tipo**, escolha **Regimento**. Preencha o **Título** e cole o **Texto**.
4. Em **Natureza da revisão**, marque **Material** quando a mudança mexe nas regras, ou **De redação** quando só corrige o texto. A revisão material manda um Termo novo para todos os membros que contam para o quórum assinarem; a de redação não pede assinatura de ninguém.

   ![A publicação de uma revisão do Regimento](publicar-regimento.png)

5. Clique em **Enviar para assinatura**. O Regimento vai por e-mail para o Responsável técnico do hospital, a pessoa marcada no cadastro de usuários, e para a Presidência do Núcleo, e só vira o vigente quando os dois assinam. Até lá a versão atual continua valendo, e a nova aparece no alto como **Aguardando assinatura**, com quem já assinou.
6. Se a assinatura travar, use **Reconsultar status da assinatura** ou **Reenviar para assinatura**, na caixa da versão que espera. O envio que saiu antes para a Diretoria Executiva se corrige pelo **Reenviar para assinatura**: o envio antigo é cancelado e o novo vai para o Responsável técnico.

Nenhuma versão se apaga nem se edita: a correção é sempre uma versão nova. O Plano de Segurança do Paciente segue o mesmo caminho, e o Ato de designação também, mas ele é assinado só pelo Responsável técnico.

## Marcar o Responsável técnico

1. No menu da esquerda, clique em **Admin** e depois em **Usuários**. Só o Super admin vê essa área.
2. Clique no nome da pessoa e, na ficha dela, clique em **Editar**.
3. Em **Acesso à Segurança do Paciente**, marque a caixa **Responsável técnico**. Só uma pessoa fica marcada por vez: marcar uma desmarca quem estava.

   ![A caixa Responsável técnico no cadastro do usuário](responsavel-tecnico.png)

4. Se quiser, escreva o **Motivo da alteração**, e clique em **Salvar**. A troca entra no **Histórico recente** da pessoa, com quem trocou e quando.

Para deixar ninguém marcado, desmarque a caixa e salve. Sem ninguém marcado, o envio do Ato de designação, do Regimento e do Plano não sai, e a tela diz **Não há Responsável técnico marcado no cadastro para assinar**. Trocar o Responsável técnico não mexe no documento que já foi para assinatura: ele segue com quem estava nele, e o **Reenviar para assinatura** manda de novo para o Responsável técnico de agora.

## Registrar uma capacitação e confirmar presença

1. Em **Núcleo**, clique em **Capacitações**.
2. Clique em **Registrar capacitação**. Preencha o **Título**, a **Data**, a **Carga horária (horas)**, o **Instrutor**, a **Formação do instrutor** (por exemplo, enfermeira do trabalho) e o **Público**: Membros do Núcleo ou Profissionais. Marque os **Temas tratados** e, em **Participantes**, quem estava na lista. Sem a formação do instrutor, a capacitação não é salva.

   ![O registro de uma capacitação](registrar-capacitacao.png)

3. Clique em **Salvar**. A capacitação aparece na lista com a formação logo abaixo do nome do instrutor e cada participante marcado como **Não confirmou**. As capacitações registradas antes desse campo mostram "Formação não informada".
4. Cada participante abre a mesma tela e clica em **Confirmar minha presença**, no cartão da capacitação. O botão aparece a partir do dia da capacitação. Depois do toque, a linha da pessoa mostra **Confirmou em**, com a data e a hora.

   ![As capacitações com a presença confirmada de cada participante](capacitacoes.png)

5. Em **Temas mínimos por membro**, veja quantos temas cada membro já cobriu. A conta usa só as capacitações em que ele confirmou presença.
6. A lista **Temas mínimos**, no fim da tela, muda com **Incluir tema**, **Renomear** e **Desativar**.

## Acompanhar a agenda regulatória

1. Em **Núcleo**, clique em **Agenda regulatória**. Cada obrigação aparece num cartão com a periodicidade, a **Próxima data**, o **Último resultado** e o link, quando houver.
2. Para incluir uma obrigação, clique em **Incluir evento** e preencha **Evento**, **Periodicidade**, **Detalhe da periodicidade**, **Próxima data**, **Lembrar quantos dias antes** e **Link**. Clique em **Salvar**.
3. Quando a próxima data fica a menos dias do que a antecedência escolhida, o aplicativo abre uma Pendência de lembrete para a Presidência. O cartão mostra **Lembrete aberto**, com o número da pendência e o prazo; passado o prazo, **Lembrete atrasado**. Esse lembrete fica só no aplicativo, sem e-mail.

   ![A agenda regulatória com um lembrete aberto](agenda.png)

4. Depois de cumprir a obrigação, clique em **Registrar resultado**, escreva o **Resultado**, confira a data em **Feito em** e clique em **Registrar**. O lembrete fecha, o resultado vira o último do cartão e a próxima data anda pela periodicidade. A obrigação avulsa não se repete.
5. Para mudar a data ou o link, clique em **Editar**. A obrigação que deixou de valer se desliga em **Desativar**.

## Fazer a reunião do Núcleo, da pauta à ata assinada

1. No menu da esquerda, em **NSP**, clique em **Reuniões**. As reuniões do Núcleo aparecem mês a mês.
2. No começo do ano, clique em **Gerar o calendário do ano**, escolha o **Ano**, o **Dia do mês** e a **Hora** e clique em **Gerar**. O aplicativo cria as doze reuniões ordinárias, uma por mês; o dia que cai em fim de semana ou feriado vai para o próximo dia útil. Para uma reunião fora do calendário, clique em **Nova reunião**, escolha o **Tipo** e preencha o título, a data e a hora.

   ![As reuniões do Núcleo, mês a mês](reunioes.png)

3. Cinco dias úteis antes da reunião, a pauta fica pronta. Clique em **Pauta**, ao lado da reunião, para ver os blocos que o aplicativo montou, com a situação de hoje de cada pendência.
4. Para mudar algum item, clique em **Editar a pauta**, faça o ajuste e clique em **Salvar a pauta**.
5. Clique em **Convocar os membros**. A convocação vai por e-mail, e a pauta passa a mostrar quem foi convocado.

   ![A pauta da reunião, depois da convocação](pauta.png)

6. No dia, clique em **Presença**, embaixo da reunião. Marque cada pessoa como Presente, Ausente, Ausente justificado ou Convidado. Para alguém de fora do Núcleo, escolha a pessoa e clique em **Acrescentar**. Clique em **Salvar presença**.
7. Veja o quórum, embaixo da lista. Com o mínimo de presentes e a Presidência ou o suplente na sala, aparece **Reunião instalada**. Sem quórum, escolha a **Nova data** e clique em **Registrar como não instalada e reagendar**: a reunião fica registrada como não instalada e nasce outra, na data nova.

   ![A presença e o quórum da reunião](presenca.png)

8. Depois da reunião, clique nela para abrir e, em **Transcrição**, clique em **Anexar Transcrição e Processar com IA**. A IA monta a minuta da ata em dez blocos. A identificação, as presenças, as pendências da reunião anterior e os indicadores vêm do aplicativo; o resto vem da transcrição.
9. Leia a ata. Clique em **Revisar** para reescrever o plano de ação, os alertas sanitários e a próxima reunião, um item por linha, e para ajustar as deliberações, cada uma com o responsável e o prazo. Clique em **Salvar a revisão**. Os **Trechos para conferir na gravação**, no fim, apontam o que vale ouvir de novo antes de validar.

   ![A ata do Núcleo em dez blocos, à espera da validação](ata-do-nucleo.png)

10. Clique em **Validar a ata**. Só a Presidência, o suplente em exercício ou quem tem Acesso pleno valida. Cada deliberação vira uma Pendência, e a ata vai por e-mail para a assinatura eletrônica de todos os presentes.
11. A ata encerra sozinha 5 dias úteis depois do envio, com as assinaturas que tiver, e registra quem não assinou. A ata encerrada entra em **Documentos**, numerada, e se baixa pelo botão **Baixar a ata assinada**.

    ![A ata encerrada, pronta para baixar](ata-assinada.png)

12. Se alguém recusar a assinatura ou o envio for cancelado, a ata mostra o aviso e não encerra sozinha. Clique em **Reenviar para assinatura**: a ata vai de novo para todos os presentes, inclusive quem já tinha assinado, e os 5 dias úteis recomeçam do reenvio.

A transcrição anexada é apagada 30 dias depois de a ata ser assinada. Para uma conversa curta de segurança num setor, escolha o tipo **Reunião rápida de segurança** em **Nova reunião**: ela não tem ata nem assinatura, só o setor, quem participou e até três linhas do que foi conversado.

## Notificar um incidente pelo QR, pelo endereço ou pelo botão do módulo

1. Abra o formulário por uma das três portas: o QR do Núcleo, na tela dos computadores assistenciais, no cartaz ou no celular; o endereço da página, pelo ícone nos computadores do hospital; ou, com login, o botão **Notificar incidente**, no alto do grupo **NSP** do menu. Pelo QR e pelo endereço não precisa de login, e o formulário abre na trilha de notificação, em cinco telas curtas. Pelo botão do módulo, a identificação já vem com o seu nome e o seu e-mail, e o formulário segue em quatro telas, sem a primeira da trilha.
2. Em **O que aconteceu**, toque no botão que mais parece com o que aconteceu: **Queda**, **Lesão de pele**, **Identificação do paciente**, **Medicamento**, **Infecção**, **Sangue e transfusão**, **Sonda, cateter ou dreno**, **Cirurgia**, **Dieta**, **Exame de laboratório**, **Choque, queimadura ou corte** ou **Outro**. Responda as duas ou três perguntas que aparecem para aquele botão. Se não viu ou não sabe, toque em **Não sei**. Medicamento, infecção e transfusão não têm perguntas: o botão mostra que o caso vai também para a Farmácia, a CCIH ou a Agência Transfusional. Clique em **Continuar**.

   ![A trilha do QR, com o botão Queda e as perguntas dele](notificar-trilha.png)

3. Em **Conte o que aconteceu**, escreva com as suas palavras, em até 2.000 caracteres, sem o nome do paciente. Em **O incidente envolveu um paciente?**, escolha **Sim** ou **Não**. No Sim, preencha pelo menos um entre o **Nome do paciente**, o **Leito** e o **Atendimento**: esses campos ficam fora do relato e só a Presidência do Núcleo, quem investiga e quem tem Acesso pleno veem. Em **Fotos ou PDF**, anexe até 3 arquivos, somando menos de 9 MB. Clique em **Continuar**.

   ![O relato e o paciente, em campos separados](notificar-relato-e-paciente.png)

4. Em **Onde e quando**, escolha o **Setor** na lista. A **Data**, o **Turno** e a **Hora aproximada** já vêm com o momento de agora: mude se o incidente foi em outra hora.
5. Em **O paciente foi atingido**, diga se o incidente chegou ao paciente. Se chegou com dano, ou se você não sabe, a tela pergunta também se foi grave ou se houve morte. Se quiser, conte em **O que foi feito na hora** o que a equipe fez logo depois.
6. Em **Identificação**, escolha **Com o meu nome** ou **Sem me identificar**. O nome aparece só para a Presidência do Núcleo e para o Diretor Executivo. Quem não se identifica não deixa nome nem contato. Se a resposta escolhida na primeira tela é um evento que nunca deveria ocorrer, aparece o aviso **Prazo de 72 horas**, pedindo para enviar agora.
7. Clique em **Enviar notificação**. O protocolo aparece na hora, no formato NSP-2026-0042, sem esperar o agente de triagem. Quem notificou sem se identificar recebe também um código de acompanhamento: anote ou copie, porque ele aparece só nessa tela e ninguém consegue recuperá-lo depois.

   ![O protocolo e o código de acompanhamento, logo depois do envio](notificar-protocolo.png)

Na trilha, o setor, a data, o plantão, o paciente (ou a resposta de que não envolveu paciente) e até onde o incidente chegou são obrigatórios: a tela não segue sem eles. O botão e as respostas da primeira tela já dão o tipo do Notivisa, e quem notifica não precisa conhecer a classificação. O rodapé de toda tela lembra que notificar não gera punição. Quando quem notifica marca que foi grave ou houve morte, a Presidência, o suplente, quem tem Acesso pleno e a Diretoria Executiva recebem um e-mail na hora, a qualquer dia e horário, com o protocolo e o setor, sem o relato. Quem se identificou e deixou um e-mail recebe a confirmação de recebimento com o protocolo. O QR e o endereço ficam em **Configuração**, na seção **QR e endereço da notificação**: o botão **Baixar o QR** baixa a imagem para o cartaz e para o papel de parede dos computadores, e o botão **Copiar** copia o endereço para a TI criar o ícone.

## Acompanhar uma notificação

1. Na tela do protocolo, clique em **Acompanhar a notificação**. A página de acompanhamento também abre pelo endereço da notificação com /acompanhar no fim, sem login.
2. Em **Como você notificou?**, escolha **Notifiquei sem me identificar** ou **Notifiquei com o meu nome**.
3. Digite o **Protocolo** e, conforme a escolha, o **Código de acompanhamento** ou o **E-mail ou telefone** que você deixou.
4. Clique em **Consultar**. A página mostra o estado da notificação: Recebida, Em análise ou Concluída. Se o Núcleo marcou o caso como fora de escopo, aparece também a orientação que ele deixou para você.

   ![O acompanhamento de uma notificação em análise](acompanhar.png)

Se algum dado estiver errado, a resposta é sempre a mesma, sem dizer qual parte errou. A página não mostra o relato nem quem notificou.

## Fazer um registro rápido

1. No menu da esquerda, em **NSP**, clique em **Notificações**.
2. No alto da tela, em **Registro rápido**, escreva **O que foi encontrado** e escolha o **Setor** e a **Data**.
3. Em **Origem**, escolha de onde veio: **Busca ativa**, **Ronda**, **Reunião rápida**, **Auditoria** ou **Outra**.

   ![O registro rápido de um incidente que o Núcleo encontrou](registro-rapido.png)

4. Clique em **Registrar**. A tela mostra o protocolo, e a notificação entra na lista e na fila de triagem como qualquer outra. Você fica como autor, com o nome e o e-mail da sua conta.

O registro rápido é da Presidência e do membro com o Termo assinado, para o incidente que o próprio Núcleo encontra. Quem ainda não assinou o Termo, e quem é de fora do Núcleo, notifica pelo botão **Notificar incidente**.

## Fazer a triagem de uma notificação

1. No menu da esquerda, em **NSP**, clique em **Visão geral**. Os casos graves que esperam a triagem aparecem em destaque no alto. Logo abaixo, a faixa **O que exige ação hoje** mostra os casos das faixas A e B abertos, as triagens pendentes por idade, os prazos legais a vencer e os Termos pendentes. Cada grupo leva à tela onde se resolve, e o que está mais perto de vencer aparece em destaque.

   ![A faixa do que exige ação hoje, na Visão geral do módulo](acao-de-hoje.png)

2. Clique em **Notificações** e depois em **Fila de triagem**. A fila traz as notificações que esperam a triagem, da mais antiga para a mais nova, com o protocolo, o setor, a data e há quantos dias cada uma chegou. Ela não mostra o relato nem quem notificou.

   ![A fila de triagem](fila-de-triagem.png)

3. Clique no protocolo. A tela da triagem abre com o relato, as respostas de quem notificou e os anexos à esquerda.
4. Enquanto o agente de triagem estiver desligado, toda notificação chega em **Classificar manualmente**, com os campos em branco. Preencha o **Assunto**, a **Natureza** e o **Grau de dano**. Em **Destino**, escolha **Notivisa, formulário do Núcleo**, **Farmácia, no VigiMed**, **CCIH, no Notivisa 1.0**, **Agência Transfusional, no Notivisa 1.0** ou **Nenhum, não é do Núcleo**. No Notivisa, escolha o **Tipo do Notivisa** e responda as perguntas da sublista dele, com as mesmas opções da tela da Anvisa. Depois preencha o **Incidente**, o **Evento que nunca deveria ocorrer**, o **Protocolo básico** e o **Canal**, e marque **IRAS** ou **Risco de imagem** quando for o caso. A **Faixa calculada** sai sozinha da natureza e do grau de dano. Em **Calculado pelo sistema**, a tela mostra quantas vezes o mesmo tipo do Notivisa aconteceu no setor em 60 dias, a frequência, a prioridade e os casos parecidos.

   ![A triagem de uma notificação que chegou para classificar manualmente](triagem-manual.png)

5. Quando o caso pede conferência (faixa A ou B, relato que fala em morte, evento que nunca deveria ocorrer marcado como possível, ou quem notificou marcou grave), o alto da tela mostra **Caso grave: confirme cada campo. O prazo legal já está correndo.** Marque a caixa **Conferi** de cada campo: a confirmação só libera com todas marcadas.
6. Clique em **Confirmar a classificação**. O caso passa a Classificada, ou a Em análise agregada quando é quase erro, circunstância de risco ou incidente sem dano.
7. Clique em **Ver os prazos do caso**. Cada prazo do Regimento aparece com a data e a hora, e o alto mostra até quando notificar à vigilância sanitária: no VigiMed, quando é erro de medicação, e no NOTIVISA nos outros casos.

   ![Os prazos de um caso classificado](prazos-do-caso.png)

8. Na tela do caso, confira **Notificações parecidas**: o app aponta as notificações do mesmo dia ou do dia vizinho que batem em pelo menos dois entre o setor, o plantão, o paciente e o tipo, com o que bateu escrito ao lado. Se for o mesmo incidente, clique em **Juntar a este caso**, e a parecida vira um relato deste caso. **Usar como principal** faz o contrário: este caso vira um relato da parecida.

   ![As notificações parecidas, com o que bateu em cada uma](mesmo-incidente.png)

9. Em **Quem investiga**, marque em **Quem foi citado** cada pessoa que a notificação cita. Nas faixas C, D e E, o app sugere o titular do setor da ocorrência, ou o substituto quando o titular foi citado. Nas faixas A e B, a escolha é de uma pessoa só, entre a Presidência, a diretora médica e o diretor técnico, e o titular do setor colabora sem concluir. Confirme a sugestão ou troque em **Quem investiga**, e clique em **Designar**.

   ![O quadro Quem investiga, com a sugestão do titular do setor](quem-investiga.png)

Nas faixas A e B, a confirmação já programa a reunião de análise de evento na data-limite (7 dias úteis na faixa A, 15 na faixa B) e manda na hora o e-mail à Direção, sem o relato. Quem notificou com o nome e deixou um e-mail recebe o aviso de que a notificação está em análise. Faltando 24 horas para o fim do prazo de 72 horas de um caso da faixa A que ainda não foi notificado, a Presidência, o suplente e quem tem Acesso pleno recebem um e-mail urgente.

Quando o agente for ligado, a tela mostra à direita a **Sugestão** dele, no tipo do Notivisa: **Confirmar** aceita como veio, e **Ajustar** abre os campos para mudar o que discordar. O evento que nunca deveria ocorrer marcado pelo agente como possível já conta as 72 horas: o alto da tela mostra quando vence esse prazo provisório, e a Presidência confirma ou descarta o evento em **Ajustar**, sempre com o **Motivo da decisão sobre o evento**. Se a aprovação em lote estiver ligada, a fila ganha uma caixa de marcar nos casos sugeridos nas faixas D e E, e o botão **Confirmar em lote** confirma todos os marcados de uma vez.

Quem foi citado e a chefia direta dele não aparecem para investigar, e o app recusa a designação com o motivo. A designação também trava sem setor, data e paciente (ou a resposta de que não envolveu paciente): a tela mostra **Complete antes de designar** com o que falta. Quem investiga recebe um e-mail que só avisa da designação, com o link e nada do caso, e precisa de login no app. Vencido o prazo interno da investigação, a cobrança sobe um degrau por dia útil: quem investiga e o titular do setor, depois o substituto, o gestor, a Presidência e a Diretoria Executiva. Para pedir as seções 5 a 10 do Notivisa num caso que não é da faixa A, clique em **Pedir as seções 5 a 10**. No caso juntado a outro, **Desvincular** desfaz o vínculo; o caso principal mostra os relatos de todos e é o único que conta nos indicadores.

## Encaminhar uma notificação a outro canal

1. Na tela da triagem, clique em **Encaminhar**.
2. Marque um ou mais destinos. **Núcleo** mantém o caso na triagem, junto do outro destino. **Ouvidoria** manda ao ouvidor um e-mail com o protocolo, o motivo e o relato. **Canal de Conduta** não envia nada: a tela mostra como orientar quem notificou. **Segurança do Trabalho** e **Queixa técnica** mandam ao titular do setor um e-mail com o resumo do caso e o botão **Recebido**. **Fora de escopo** vai sozinho e encerra o caso.
3. Para a Segurança do Trabalho e a queixa técnica, escolha o setor em **Setor que recebe**.
4. Escreva o **Motivo, em uma frase**. No fora de escopo, escreva também a **Orientação para quem notificou**, que a pessoa vê na página de acompanhamento.

   ![O encaminhamento de um caso à Segurança do Trabalho](encaminhar.png)

5. Clique em **Registrar o encaminhamento**. O protocolo continua o mesmo. Com o Núcleo marcado, o caso segue na fila de triagem; sem ele, sai da fila como Encaminhada ou Fora de escopo.
6. Acompanhe em **Encaminhamentos**, na mesma tela, para quem o caso foi e quando o setor clicou em **Recebido**, com a data e a hora.

   ![Os encaminhamentos de um caso, com o Recebido do setor](encaminhamentos.png)

7. Medicamento, infecção e transfusão não passam pelo **Encaminhar**: na triagem, escolha em **Destino** a **Farmácia, no VigiMed**, a **CCIH, no Notivisa 1.0** ou a **Agência Transfusional, no Notivisa 1.0** e confirme. O caso sai sozinho, na hora, num e-mail ao titular vigente do setor no cadastro de responsáveis da Ouvidoria (sem titular, ao gestor; sem ninguém cadastrado, à Presidência). O e-mail só avisa e leva o link.
8. Quem responde pelo setor abre o link com o próprio login, notifica no sistema de destino e digita o número que ele deu em **Número da notificação no VigiMed** (ou no sistema da CCIH ou da hemovigilância). Depois clica em **Dar o ok**.

   ![O ok da Farmácia, com o número do VigiMed](ok-da-notificacao-externa.png)

9. Acompanhe em **Notificações**: cada caso encaminhado mostra o status, enviado, ok com o número ou atrasado.

O e-mail da Segurança do Trabalho e da queixa técnica não traz o relato nem quem notificou, e o link dele vale uma vez só, por 30 dias. Sem o clique em 2 dias úteis, o e-mail é reenviado uma única vez. Se o setor está sem titular, o e-mail vai ao gestor e a Presidência é avisada; sem titular e sem gestor, o encaminhamento é recusado.

Na Farmácia, na CCIH e na Agência Transfusional, o prazo é o prazo legal da notificação externa do caso. Sem o ok, a cobrança sobe pela escada da Ouvidoria: na véspera, lembrete ao titular e ao substituto; no vencimento, cobrança ao titular, ao substituto e ao gestor; dois dias úteis depois, aviso à Diretoria Executiva. A Agência Transfusional é terceirizada e não tem login no app: na transfusão, quem recebe o aviso e a cobrança é a Presidência, que pede o retorno à responsável da Agência e dá o ok com o número da hemovigilância.

## Notificar na Anvisa pela Ficha do Notivisa

1. No menu da esquerda, em **NSP**, clique em **Notificações** e depois em **A notificar na Anvisa**. A fila traz os casos que vão ao Notivisa, do prazo legal mais perto ao mais longe, com o protocolo, a faixa, o tipo e a data e a hora do prazo.

   ![A fila A notificar na Anvisa, ordenada pelo prazo legal](fila-do-notivisa.png)

2. Clique no caso. A **Ficha do Notivisa** abre com as seções do formulário do Núcleo, na mesma ordem e com as mesmas palavras da tela da Anvisa.
3. Abra o Notivisa em outra aba. Para cada pergunta, escolha no Notivisa a opção que a ficha mostra, ou clique em **Copiar** e cole o texto, inclusive o relato. A ficha não traz o paciente: nem nome, nem leito, nem atendimento.

   ![A Ficha do Notivisa, com a resposta de cada pergunta e o botão Copiar](ficha-do-notivisa.png)

4. A pergunta obrigatória ainda sem resposta aparece com **Falta. Quem traz:** e quem deve trazê-la: a Triagem (tipo, sublista e grau do dano), a Ouvidoria (o dado que faltou no caso que veio de lá) ou quem investiga (as características do paciente, a unidade, a fase da assistência e as seções 5 a 10).
5. Depois de enviar no Notivisa, cole em **Número do Notivisa** o número que ele deu e clique em **Gravar o número**. O caso sai da fila, e o número não se troca depois.

Na faixa A, o Notivisa pede as seções 5 a 10 em até 60 dias do incidente. Quando a investigação termina, o caso volta à fila com a marca **Seções 5 a 10**, e a ficha já traz o que quem investiga marcou. Complete a notificação no Notivisa e clique em **Seções 5 a 10 enviadas**: o caso sai da fila. A fila e a ficha são da Presidência e de quem tem Acesso pleno.

## Investigar um caso

1. Quem é designado recebe um e-mail que só avisa da designação, com o link. Clique no link e entre com o seu login: a investigação abre só para quem foi designado ou colabora, e quem ainda não tem login recebe o acesso antes da designação.
2. Leia o caso, o paciente e o **Roteiro do agente**: o que apurar, o que reunir, a primeira cronologia e os fatores a investigar. Logo abaixo vêm as **Perguntas de esclarecimento da triagem**, para responder com o prontuário. Com o agente fora do ar, a investigação abre sem o roteiro.

   ![O roteiro do agente no alto da investigação](investigacao-roteiro.png)

3. Em **Retorno da investigação**, preencha o **Paciente tirado do prontuário** (nome e atendimento), confirme ou corrija o **Tipo do Notivisa** e as perguntas da sublista, e responda o bloco do tipo: na queda, a escala de risco de queda e a pontuação; na lesão por pressão, o escore de Braden; no cateter com flebite, o grau da flebite.
4. Escreva os **Fatores contribuintes** e a **Ação imediata**. Na faixa A, ou quando a Presidência pede, marque também pelo menos uma opção em cada uma das seções 5 a 10 do Notivisa.

   ![O retorno em camadas, com o paciente, o tipo e o bloco da queda](investigacao-retorno.png)

5. Clique em **Gravar rascunho** quantas vezes quiser. Quem colabora também grava, mas só quem foi designado conclui.
6. Clique em **Concluir a investigação**. O agente revisa o retorno: suficiente, a investigação conclui. Insuficiente, a tela mostra **O agente achou o retorno insuficiente**, com os motivos, e pergunta **Quer corrigir antes de concluir?**. **Corrigir** volta ao retorno; **Concluir assim mesmo** conclui do jeito que está.

   ![A revisão do agente, com os motivos e as duas saídas](revisao-do-agente.png)

7. Na tela do caso, em **Quem investiga**, a Presidência vê a investigação concluída. Quando ela foi concluída depois do aviso, aparece **Concluída depois de aviso**, com os motivos do agente. Para pedir o que faltou, a Presidência escreve o **Motivo da devolução** e clica em **Devolver a investigação**: quem investiga recebe de volta, com o motivo no alto, corrige e conclui de novo.

   ![A investigação concluída depois de aviso, com o Devolver](devolver-investigacao.png)

O agente olha cinco pontos na revisão: pergunta do roteiro sem resposta, fator ou ação descritos de forma vaga, fator sem um fato que o sustente, dano moderado ou maior só com ações fracas (treinamento, orientação, aviso) e ação dirigida a uma pessoa em vez de ao sistema. Ele lê o caso e o retorno sem o paciente. Com o agente fora do ar, sem vaga no dia ou passando do tempo, a investigação conclui sem revisão, sem travar. Sem o que falta no retorno, o app não conclui e diz o que completar. Ao concluir, o tipo e a sublista corrigidos passam para a triagem e para a Ficha do Notivisa, e a cobrança para. A Presidência devolve uma vez só.

## Registrar a ausência da Presidência

1. Em **Núcleo**, clique em **Membros** e no nome do suplente. A ficha abre embaixo da linha dele.
2. Em **Ausência da Presidência**, escolha o **Primeiro dia da ausência** e o **Último dia da ausência**.

   ![A ausência da Presidência, na ficha do suplente](ausencia-da-presidencia.png)

3. Clique em **Registrar ausência**. O registro entra no **Histórico de mudanças** do suplente, com quem registrou e o período, e depois não se edita nem se apaga.
4. Nesses dias, contando os dois, o suplente responde pela Presidência no módulo: confirma a triagem e vê quem notificou. Fora do período, ele volta a ser membro.

Só a Presidência e quem tem Acesso pleno registram a ausência. O suplente em exercício não registra nenhuma, nem a dele. Na reunião, continua valendo a regra da ata: quando a Presidência falta, o suplente presente conduz.

## Ajustar a tabela de prazos

1. No menu da esquerda, em **NSP**, clique em **Configuração**.
2. Em **Tabela de prazos**, os **Prazos internos** aparecem por etapa, com um prazo para cada faixa: a confirmação a quem notificou, a comunicação à Direção, a triagem e classificação, o início e a conclusão da investigação e a reunião de análise.

   ![A tabela de prazos do Núcleo, na Configuração](tabela-de-prazos.png)

3. Para mudar um prazo, digite o número, escolha a unidade (horas corridas, horas úteis, dias corridos ou dias úteis) e clique em **Salvar**, na linha da faixa. Para deixar a faixa sem prazo, escolha **sem prazo próprio**.
4. A tela mostra **Prazo salvo. Vale para os casos confirmados daqui para a frente.**, e a mudança entra no **Histórico**, no fim da tabela, com quem mudou, quando, o valor antigo e o novo.

O caso já classificado guarda os prazos do dia em que foi confirmado. Os **Prazos legais** vêm da norma e aparecem só para leitura: 72 horas corridas do incidente na faixa A, até o 15º dia útil do mês seguinte nos outros casos, e 60 dias corridos para completar a notificação da faixa A. Só a Presidência e quem tem Acesso pleno mudam a tabela.

## Recalibrar o agente

1. Aos 30 e aos 60 dias da primeira notificação registrada, quem tem Acesso pleno recebe no Início do aplicativo a pendência **Recalibrar o agente do NSP**, com prazo de uma semana. Clique em **Abrir a recalibração**. A mesma tela abre pela **Configuração**, no link **Abrir a recalibração do agente**.
2. Leia os itens da **Auditoria de 30 dias** e da **Auditoria de 60 dias**. O que já tem dado sai calculado pelo aplicativo, e o item com número fora do esperado mostra **Sinal de alerta aceso**. O resto aparece como **Sem dados nesta fase**.
3. Em **Recalibrações**, escolha a decisão: **Manter o agente como está**, **Ajustar o prompt e a base** ou **Ligar a aprovação em lote**.

   ![A recalibração de 30 dias, com a decisão escolhida](recalibracao.png)

4. Clique em **Registrar a decisão**. A decisão fica gravada com o nome de quem decidiu e o dia, e não muda depois.

A Presidência lê a tela, mas quem decide é quem tem Acesso pleno. Ligar a aprovação em lote só é aceito com concordância de 90% ou mais nas últimas 4 semanas, nos casos das faixas D e E confirmados. Enquanto o agente estiver desligado, não há sugestão para comparar: a **Concordância do agente**, na Configuração, fica sem casos, e o aplicativo recusa ligar o lote.

O agente nasce desligado. Antes de ligar, e a cada mudança no prompt ou na base, a Vitta roda o teste de aceite com os 144 casos da Diretoria, três vezes cada, já no tipo do Notivisa: a meta é acertar o tipo do Notivisa em pelo menos 85% dos casos, sem rebaixar nenhum caso das faixas A ou B e reconhecendo todo evento que nunca deveria ocorrer de confiança alta. Na recalibração e na concordância, a diferença entre o agente e a Presidência aparece no **Tipo do Notivisa**.

## O ciclo do membro

```fluxograma
inicio cadastro 1,1: Cadastrar membro | A Presidência escolhe a pessoa, o papel e a vigência.
passo termo 2,1: Termo enviado | Um documento só, com o Termo de Adesão e o Regimento vigente, vai por e-mail para a pessoa.
decisao assinou 3,1: Assinou?
passo espera 3,2: Aguardando assinatura | Avisos aos 3, 7 e 14 dias. A Presidência pode reconsultar, reenviar ou liberar.
passo ativo 4,1: Ativo | Abre as atas, os documentos e as capacitações, e conta para o quórum.
fim encerrado 4,2: Encerrado | A participação vai para o histórico e continua na composição dos dias em que valia.
passo avencer 5,1: A vencer | Avisos 60 e 30 dias antes do fim da vigência.
passo termonovo 5,2: Termo novo | Vai por e-mail para a pessoa assinar. Quem já tinha assinado continua no estado em que estava, sem os avisos de 3, 7 e 14 dias.
decisao renovou 6,1: Renovou?
passo carencia 6,2: Em carência | Até 30 dias depois do fim, ainda conta para o quórum e ainda dá para renovar.
fim vencido 7,2: Vencido | A carência acabou sem renovação. A Presidência e a Diretoria Executiva são avisadas.
cadastro -> termo
termo -> assinou
assinou -> ativo: sim
assinou -> espera: não
espera -> termo: reenviado
espera -> ativo: liberado com justificativa
ativo -> termonovo: mudou o papel ou revisão material do Regimento
termonovo -> ativo: segue valendo, sem esperar a assinatura
ativo -> encerrado: encerrar participação
ativo -> avencer
avencer -> renovou
renovou -> termonovo: renovou
renovou -> carencia: não
carencia -> termonovo: renovou na carência
carencia -> vencido: a carência acabou
```

## O ciclo da reunião

```fluxograma
inicio calendario 1,1: Calendário do ano | Doze reuniões ordinárias, uma por mês, ou uma reunião criada à mão.
passo pauta 2,1: Pauta pronta | Cinco dias úteis antes, montada pelo aplicativo com a situação de hoje de cada pendência.
passo convocacao 3,1: Convocar os membros | A Presidência ajusta a pauta, se quiser, e convoca em um clique.
passo presenca 4,1: Presença | No dia, a Presidência marca quem veio.
decisao quorum 5,1: Tem quórum?
passo naoinstalada 5,2: Não instalada | A reunião fica registrada e nasce outra, na nova data.
passo transcricao 6,1: Transcrição anexada | A IA monta a minuta da ata em dez blocos.
passo validar 7,1: Revisar e Validar a ata | A Presidência revisa e valida. Cada deliberação vira Pendência.
passo assinatura 8,1: Assinatura dos presentes | A ata vai por e-mail para todos os presentes.
decisao cancelado 9,1: Envio cancelado?
passo reenvio 9,2: Reenviar para assinatura | Vai de novo para todos os presentes, e o prazo de 5 dias úteis recomeça.
fim encerrada 10,1: Ata encerrada | 5 dias úteis depois do envio, com as assinaturas que tiver. Entra em Documentos.
calendario -> pauta
pauta -> convocacao
convocacao -> presenca
presenca -> quorum
quorum -> transcricao: sim
quorum -> naoinstalada: não
naoinstalada -> pauta: nova data
transcricao -> validar
validar -> assinatura
assinatura -> cancelado
cancelado -> encerrada: não
cancelado -> reenvio: sim
reenvio -> assinatura
```

## O ciclo da notificação

```fluxograma
inicio notificacao 1,1: Notificação | Pela trilha do QR ou do endereço, pelo botão do módulo, pelo registro rápido ou vinda da Ouvidoria.
passo protocolo 2,1: Protocolo na hora | Sai antes de qualquer triagem, sem esperar o agente. Quem não se identificou recebe também o código de acompanhamento.
decisao grave 3,1: Grave ou houve morte?
passo alerta 3,2: Alerta por e-mail | Na hora, a qualquer dia e horário, para a Presidência, o suplente, o Acesso pleno e a Diretoria Executiva.
passo fila 4,1: Fila de triagem | Enquanto o agente estiver desligado, a notificação chega para classificar manualmente.
decisao encaminhar 5,1: Encaminhar?
passo outro 5,2: Outro canal | Ouvidoria, Canal de Conduta, Segurança do Trabalho ou queixa técnica, com o mesmo protocolo.
fim fora 6,2: Fora de escopo | O caso se encerra com uma orientação, que quem notificou vê no acompanhamento.
passo triagem 6,1: Triagem da Presidência | Classifica no tipo do Notivisa, confere campo a campo no caso grave e confirma. O evento possível que nunca deveria ocorrer já conta as 72 horas.
fim agregada 7,2: Em análise agregada | Quase erro, circunstância de risco ou incidente sem dano.
passo classificada 7,1: Classificada | O caso ganha os prazos do Regimento e o prazo da notificação à vigilância sanitária.
fim reuniao 7,3: Reunião de análise | Programada na data-limite, com o e-mail à Direção na hora.
passo designacao 8,1: Designação de quem investiga | Pela faixa. Quem foi citado e a chefia direta dele ficam de fora, e a designação trava sem setor, data e paciente.
passo ficha 8,2: A notificar na Anvisa | A Ficha do Notivisa, na ordem do formulário, com o Copiar. A Presidência grava o número.
passo externa 8,3: Farmácia, CCIH ou Agência Transfusional | E-mail na hora ao titular do setor, que dá o ok com o número. Sem o ok, a cobrança sobe pela escada.
passo investigacao 9,1: Investigação | Só com login. O roteiro do agente no alto e o retorno em camadas.
fim notificada 9,2: Notificada na Anvisa | O caso sai da fila.
fim okexterno 9,3: Ok com o número | O status aparece na lista de Notificações.
decisao revisao 10,1: Revisão do agente: suficiente?
passo aviso 10,2: Aviso de insuficiente | A tela mostra os motivos e pergunta se a pessoa quer corrigir.
passo concluida 11,1: Investigação concluída | O tipo corrigido passa para a triagem e para a Ficha, e a cobrança para.
decisao devolve 12,1: A Presidência devolve?
fim investigado 13,1: Caso investigado
notificacao -> protocolo
protocolo -> grave
grave -> alerta: sim
grave -> fila: não
alerta -> fila
fila -> encaminhar
encaminhar -> triagem: não
encaminhar -> outro: sim
encaminhar -> fora: fora de escopo
outro -> fila: com o Núcleo marcado
triagem -> agregada: quase erro, risco ou sem dano
triagem -> classificada: os demais
classificada -> reuniao: faixa A ou B
classificada -> designacao
classificada -> ficha: vai ao Notivisa
classificada -> externa: medicamento, infecção ou transfusão
ficha -> notificada
externa -> okexterno
designacao -> investigacao
investigacao -> revisao: concluir
revisao -> concluida: sim
revisao -> aviso: não
aviso -> investigacao: corrigir
aviso -> concluida: concluir assim mesmo
concluida -> devolve
concluida -> ficha: faixa A, com as seções 5 a 10
devolve -> investigacao: sim, uma vez só
devolve -> investigado: não
```
