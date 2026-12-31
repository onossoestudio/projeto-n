-- O preço vem só de Serviços e programas. Valor antigo por tipo de consulta não pode continuar cobrando sem tela para mudar.
update app.consultorio set regras = jsonb_set(regras, '{precos}', '{}') where coalesce(regras -> 'precos', '{}') <> '{}';
