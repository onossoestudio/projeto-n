# Nutri App

App de consultório para nutricionista que atende sozinha: ficha, agenda, prontuário, avaliação, exames, plano alimentar, documentos, financeiro enxuto e espaço do paciente no navegador. Projeto em teste, só com dados fictícios. Nada aqui substitui avaliação profissional.

## O que tem

- **Consultório:** pacientes, agenda com link público, pré-consulta, questionários, anamnese, prontuário, gravação e videochamada, avaliação física, curvas de crescimento, gestação, exames, cálculo energético, plano alimentar, suplementação, orientações, documentos com verificação pública.
- **Paciente:** plano, diário, água, monitoramento, consultas e avisos, em um site que se instala na tela de início.
- **IA opcional:** resumo de consulta, leitura de exames, laudos e rótulos, plano por voz e assistente. Tudo vira rascunho até a revisão da nutricionista.
- **Equipe:** secretária e estagiária veem só o que a função permite.

## Feito com

Next.js, React, TypeScript, Postgres com segurança por linha, Better Auth e Vitest. Sem biblioteca de interface.

## Rodar

1. `npm install`
2. Copie `.env.example` para `.env.local` e preencha.
3. `npm run dev` e abra http://localhost:3100

O banco local (PGlite) fica em `.dados/banco`. Os e-mails de teste ficam em `.dados/caixa-de-entrada`. Com o servidor aberto, `node scripts/contas-teste.mjs` cria três contas fictícias.

## Conferir

`npm run typecheck`, `npm test` e `npm run build`.

## Segurança

- Cada linha do banco pertence a um consultório, e o Postgres recusa o acesso de fora, mesmo que o código erre.
- Quem abre consultório precisa estar em `QUEM_ABRE` e usar verificação em duas etapas.
- Links públicos levam o código depois do `#`, que não chega aos registros do servidor.
- Todo acesso a dados do consultório passa por `dados()`, em `src/servidor/contexto.ts`.
- Achou uma falha? Use a aba Security do repositório, em particular.

## Publicar

1. Crie o banco e rode `npm run migrar` com `DONO_URL` e `SERVIDOR_SENHA`.
2. Preencha na hospedagem as variáveis de `.env.example`, menos as marcadas como só do computador.
3. Nunca altere uma migração já aplicada. Crie outra em `src/db/migracoes`.

## Cópia de segurança

Toda semana, `/api/copia` cifra o banco e os anexos e guarda no Google Drive, com as oito cópias mais novas. A chave `COPIA_CHAVE` precisa ficar guardada também em outro lugar: sem ela, a cópia não abre.

- `npm run copia -- ligar-drive`: autoriza o Google, uma vez.
- `npm run copia -- abrir <arquivo.pnc>`: decifra uma cópia.
- `npm run copia -- restaurar <banco.pnc>`: devolve a cópia a um banco vazio.

## Fontes

Composição de alimentos: TACO, 4ª edição, NEPA/Unicamp. Curvas de crescimento: OMS, 2006 e 2007.

## Licença

AGPL-3.0. Quem oferece uma versão modificada como serviço precisa abrir o código dela.
