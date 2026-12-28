-- CPF e endereço entram em recibo e contrato. A anotação da consulta é administrativa, como a do cadastro.
alter table app.paciente add column cpf text check (cpf ~ '^[0-9]{11}$'), add column endereco text check (length(endereco) <= 300);
grant insert (cpf, endereco), update (cpf, endereco) on app.paciente to app_usuario;
alter table app.consulta add column observacao text check (length(observacao) <= 500);
grant insert (observacao), update (observacao) on app.consulta to app_usuario;
