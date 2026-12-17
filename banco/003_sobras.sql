-- Sobras do app anterior à revisão. Só depois de o novo estar no ar.

drop table horas_especialista;

alter table clinicas
  drop column listas_ate,
  drop column agencia_nome,
  drop column agencia_email;

alter table itens drop column aba;
