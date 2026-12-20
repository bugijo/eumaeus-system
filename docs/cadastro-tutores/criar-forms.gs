// Cria o Google Forms de cadastro de tutor e pet. Rodar uma vez em script.google.com.
function criarFormularioCadastro() {
  var form = FormApp.create('Cadastro de tutor e pet');
  form.setDescription(
    'Cadastro para atendimento na clínica e no pet shop. Seus dados são usados para o cadastro do ' +
    'tutor e dos pets, para o atendimento, para contato sobre consultas, vacinas e serviços, e para ' +
    'cobrança e emissão de nota. Este formulário fica no Google Forms; depois que o cadastro é feito ' +
    'no nosso sistema, a resposta é apagada do formulário. Não repassamos seus dados a outras empresas, ' +
    'salvo quando a lei exigir. Você pode pedir a correção ou a exclusão dos dados a qualquer momento.'
  );
  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);
  form.setLimitOneResponsePerUser(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Obrigado! Recebemos seu cadastro.');

  // Tutor
  form.addSectionHeaderItem().setTitle('Tutor (responsável)');
  form.addTextItem().setTitle('Nome completo').setRequired(true);
  form.addTextItem().setTitle('Celular / WhatsApp com DDD').setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .requireTextMatchesPattern('^\\(?\\d{2}\\)?\\s?9?\\d{4}-?\\d{4}$')
      .setHelpText('Informe com DDD, ex.: (16) 99999-9999').build());
  form.addTextItem().setTitle('E-mail').setHelpText('Se não tiver, deixe em branco')
    .setValidation(FormApp.createTextValidation().requireTextIsEmail()
      .setHelpText('Informe um e-mail válido').build());
  form.addTextItem().setTitle('CPF').setHelpText('Usado em cobrança e nota fiscal')
    .setValidation(FormApp.createTextValidation()
      .requireTextMatchesPattern('^\\d{3}\\.?\\d{3}\\.?\\d{3}-?\\d{2}$')
      .setHelpText('Formato: 000.000.000-00').build());
  form.addParagraphTextItem().setTitle('Endereço (rua, número, bairro, cidade)');

  // Pets: cada seção pergunta se há outro pet
  var paginas = [];
  var perguntasOutro = [];
  for (var i = 1; i <= 3; i++) {
    paginas.push(form.addPageBreakItem().setTitle('Pet ' + i));
    form.addTextItem().setTitle('Nome do pet ' + i).setRequired(true);
    form.addMultipleChoiceItem().setTitle('Espécie do pet ' + i).setRequired(true)
      .setChoiceValues(['Cão', 'Gato']).showOtherOption(true);
    form.addTextItem().setTitle('Raça do pet ' + i).setHelpText('Se não souber, escreva SRD');
    form.addTextItem().setTitle('Data de nascimento do pet ' + i)
      .setHelpText('Se não souber, a idade aproximada');
    if (i < 3) {
      perguntasOutro.push(form.addMultipleChoiceItem()
        .setTitle('Quer cadastrar outro pet?').setRequired(true));
    }
  }

  // Autorizações
  var paginaFinal = form.addPageBreakItem().setTitle('Autorizações');
  form.addCheckboxItem().setTitle('Autorizações (opcional)').setChoiceValues([
    'Aceito receber lembretes de vacinas, consultas e serviços por WhatsApp ou e-mail',
    'Aceito receber ofertas e novidades da loja'
  ]);

  for (var j = 0; j < perguntasOutro.length; j++) {
    var q = perguntasOutro[j];
    q.setChoices([q.createChoice('Sim', paginas[j + 1]), q.createChoice('Não', paginaFinal)]);
  }

  Logger.log('Editar: ' + form.getEditUrl());
  Logger.log('Link para os tutores: ' + form.getPublishedUrl());
}
