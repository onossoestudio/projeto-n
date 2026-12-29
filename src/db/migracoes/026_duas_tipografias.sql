-- Ficam só duas tipografias: original e clássica. Quem usava uma das retiradas volta para a original.
update app.consultorio set fonte = 'original' where fonte not in ('original', 'classica');
alter table app.consultorio drop constraint consultorio_fonte_check;
alter table app.consultorio add constraint consultorio_fonte_check check (fonte in ('original', 'classica'));
