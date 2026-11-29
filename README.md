# EcoLearn — Back end (API REST)

API da plataforma web de educação ambiental gamificada **EcoLearn** (TCC — Centro Universitário Newton Paiva Wyden).
Implementa a camada de negócios descrita no capítulo 4 do TCC: **Node.js 18 + Express**, **MongoDB**, **Redis**,
**Socket.io**, autenticação **JWT** (cookies HTTPOnly) com **bcrypt**, login social **Google**, e empacotamento
**Docker** para **AWS ECS**.

## Sumário
1. [Arquitetura](#arquitetura)
2. [Estrutura de pastas](#estrutura-de-pastas)
3. [Como rodar](#como-rodar)
4. [Variáveis de ambiente](#variáveis-de-ambiente)
5. [Modelo de dados](#modelo-de-dados)
6. [Regras de gamificação](#regras-de-gamificação)
7. [Endpoints](#endpoints)
8. [Tempo real (Socket.io)](#tempo-real-socketio)
9. [Segurança](#segurança)
10. [Rastreabilidade com os requisitos do TCC](#rastreabilidade-com-os-requisitos-do-tcc)
11. [Testes](#testes)
12. [Deploy na AWS](#deploy-na-aws)
13. [Integrando com o front end](#integrando-com-o-front-end)
14. [Decisões de projeto e limitações](#decisões-de-projeto-e-limitações)

## Arquitetura

```
 Front end (React/site)            Back end (este projeto)                       Dados
┌──────────────────────┐  HTTP/REST ┌───────────────────────────────────┐   ┌──────────────┐
│ Módulos · Desafios   │ ─────────► │ Routes → Middlewares → Controllers │──►│ MongoDB      │ fonte da verdade
│ Ranking · Painel     │ ◄───────── │            ↓                       │   ├──────────────┤
│ Admin                │ WebSocket  │ Services (regras de negócio)       │──►│ Redis        │ ranking (sorted sets)
└──────────────────────┘ Socket.io  │  auth · gamificação · ranking ·    │   └──────────────┘
                                    │  progresso · notificação · relatório│   AWS S3: mídias (URLs guardadas no Conteúdo)
                                    └───────────────────────────────────┘
```

Padrão **MVC em camadas** (seção 5.2 do TCC): modelos (`models/`), controladores (`controllers/`) e rotas (`routes/`),
com uma camada de **serviços** (`services/`) que concentra as regras de negócio — o `GamificationService` citado no TCC
é o `gamification.service.js`.

## Estrutura de pastas

```
ecolearn-backend/
├── src/
│   ├── server.js                 # HTTP + Socket.io + conexões + encerramento gracioso
│   ├── app.js                    # Express: helmet, CORS, sanitização, rate limit, rotas, /health
│   ├── config/                   # env, db (Mongo), redis, passport (Google)
│   ├── models/                   # User, Module, Content, Challenge, Question, Answer, Score, Badge, QuizSession, Notification
│   ├── controllers/              # auth, user, module, content, challenge, ranking, badge, quiz, notification, admin
│   ├── routes/                   # auth, game (usuário/módulos/desafios/ranking), admin
│   ├── services/                 # auth, gamification, quiz, ranking, progress, notification, report
│   ├── middlewares/              # auth (JWT/roles), csrf, validate (zod), rateLimit, error
│   ├── validators/               # esquemas zod de todas as entradas
│   ├── sockets/                  # ranking em tempo real
│   ├── utils/                    # constantes, regras puras de gamificação e do quiz (quizRules), ApiError, logger
│   └── seeds/                    # seed.js (badges, módulos, conteúdos, 60 questões, admin) e quiz-bank.js
├── test/                         # Mocha + Chai (regras, modelos, API sem banco)
├── infra/ecs-task-definition.json
├── .github/workflows/ci.yml
├── Dockerfile · docker-compose.yml · .env.example
```

## Como rodar

### Opção A — Docker (recomendada: sobe API + MongoDB + Redis)
```bash
docker compose up --build
docker compose exec api npm run seed     # popula badges, módulos, desafios e o admin
curl http://localhost:3000/health
```
O `docker-compose.yml` cria o admin `admin@ecolearn.local` com a senha definida em `ADMIN_PASSWORD` — **troque antes de usar fora do seu computador**.

### Opção B — Local
Requer Node 18+, MongoDB 7 e (opcional) Redis 7.
```bash
cp .env.example .env        # edite os segredos JWT
npm install
npm run seed
npm run dev
```

## Variáveis de ambiente
Veja `.env.example`. Principais:

| Variável | Descrição |
|---|---|
| `MONGODB_URI` | Conexão do MongoDB |
| `REDIS_URL` | Opcional. Sem ela, o ranking é calculado no MongoDB (mais lento) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Segredos distintos; em produção, ≥ 32 caracteres (a API recusa iniciar se faltarem) |
| `CORS_ORIGINS` | Origens permitidas, separadas por vírgula (inclua o domínio do site) |
| `COOKIE_SAMESITE` / `COOKIE_SECURE` | Front em outro domínio: `none` + HTTPS (`none` força `Secure`) |
| `GOOGLE_CLIENT_ID/SECRET/CALLBACK_URL` | Opcional; habilita o login Google |
| `SMTP_*` | Opcional; sem SMTP os e-mails são apenas registrados no log |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Usados pelo `npm run seed` para criar o administrador |

## Modelo de dados
Derivado do DER do TCC (Figura 3), com 3 acréscimos necessários ao funcionamento (`Notification`, e os campos de sessão/streak no `User`).

| Coleção | Campos principais |
|---|---|
| **User** (Usuario) | name, email (único), passwordHash, googleId, role (`user`/`admin`), totalXp, level, streak{current, longest, lastDayKey}, badges[{badge, unlockedAt}] (N:M), refreshTokens[hash] |
| **Module** (Modulo) | title, description, theme, order (único), icon, published |
| **Content** (Conteudo) | module, type (`article`/`video`/`infographic`), title, body, mediaUrl, order, xpReward |
| **Challenge** (Desafio) | module, type (`quiz`/`mission`), title, xpReward, difficulty, order, prerequisite, published |
| **Question** (Questao) | challenge, statement, options[2–6], correctIndex, points, explanation |
| **Answer** (Resposta) | user, challenge, question, attempt, selected, isCorrect |
| **Score** (Pontuacao) | user, module, kind (`content`/`quiz`/`mission`/`streak`), content/challenge/dayKey, xp, note |
| **Badge** | name, description, iconUrl, type (`xp`/`streak`/`manual`), xpRequired, streakRequired |
| **Notification** | user, type, title, message, readAt |

**Idempotência do XP:** `Score` tem índices únicos parciais `(user, content)`, `(user, challenge)` e `(user, dayKey)`.
Assim, mesmo com cliques repetidos ou requisições concorrentes, cada item (ou dia de streak) pontua **uma única vez**.

## Regras de gamificação
Conforme o Quadro 1 e a seção 4.6 do TCC (constantes em `src/utils/constants.js`):

| Ação | XP |
|---|---|
| Ler artigo / infográfico | 10 |
| Assistir vídeo | 15 |
| Quiz com ≥ 70% de acerto (1ª aprovação) | 30 |
| Concluir missão | 50 |
| Streak: cada dia consecutivo de acesso (a partir do 2º) | 10 |

- **Nível** = `floor(XP / 100) + 1`.
- **Badges** (seed): as 15 conquistas do quiz (concedidas pelo `quiz.service`) e a Chama Verde (7 dias seguidos). Novos badges podem ser criados pelo painel admin.
- **Liberação de módulos:** o módulo N só abre quando o N-1 está 100% concluído (todos os conteúdos e desafios publicados).
- **Desafios encadeados:** `prerequisite` bloqueia um desafio até o anterior ser concluído (ex.: "Acordo de Paris" exige "Pegada de Carbono").
- **Correção no servidor:** o gabarito nunca é enviado antes da resposta; ao enviar, o usuário recebe feedback imediato por questão.
- Os dias de streak seguem o fuso de **Brasília**.

### Quiz gamificado (regras idênticas às do site `index.html`)
Implementado em `src/utils/quizRules.js` (funções puras) e `src/services/quiz.service.js`. **O servidor é a fonte da verdade**: o cliente nunca envia XP, só a alternativa marcada.

| Regra | Valor |
|---|---|
| Conteúdo | 5 módulos × 12 questões = 60 (`src/seeds/quiz-bank.js`) |
| XP por acerto | 5, **só na 1ª vez** que a questão é acertada |
| Aprovação do módulo | ≥ 70% (9 de 12); módulos liberam em sequência |
| Conquistas | 15: Eco-Iniciante (0), Primeiro Acerto (10), Sequência de 5 (20), 5 selos de módulo (30 cada), Gabarito Perfeito (20), Mestre Sustentável (50), Níveis 2 a 6 (0) |
| Níveis | `floor(XP/100)+1`, limitado a 6: Semente, Broto, Guardião Verde, Protetor da Natureza, Mestre Sustentável, Lenda Verde |
| XP máximo | 550 |

Cada acerto novo e cada conquista viram um lançamento na coleção `Score` (`kind = answer | achievement`), com índices únicos por `(usuário, questionKey)` e `(usuário, achievementId)`: o XP é idempotente mesmo com requisições concorrentes, e o **ranking existente (semanal/geral) soma os mesmos lançamentos**.

## Endpoints
Prefixo `/api/v1`. Erros seguem `{ "error": { "code", "message", "details?" } }`.

### Autenticação
| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/register` | Cadastro (nome, e-mail, senha ≥ 8). Concede o badge Eco-Iniciante e inicia a sessão |
| POST | `/auth/login` | Login; atualiza o streak |
| POST | `/auth/refresh` | Renova os tokens (rotação do refresh token) |
| POST | `/auth/logout` | Revoga o refresh token e limpa os cookies |
| GET | `/auth/me` | Usuário logado |
| GET | `/auth/google` · `/auth/google/callback` | Login social (501 se não configurado) |

### Jogo (usuário logado, salvo indicação)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/modules` *(público)* | Módulos com % de progresso e flag `locked` |
| GET | `/modules/:id` *(público)* | Conteúdos e desafios do módulo, com o que já foi concluído |
| GET | `/contents/:id` | Conteúdo completo |
| POST | `/contents/:id/complete` | Marca como concluído e concede XP |
| GET | `/challenges/:id` | Quiz/missão (questões **sem** gabarito) |
| POST | `/challenges/:id/submit` | Envia respostas do quiz `{answers:[{questionId, selected}]}` |
| POST | `/challenges/:id/complete` | Conclui missão `{evidence?}` |
| GET | `/quiz/me` | XP, nível (com título), progresso e as 15 conquistas com `unlocked` |
| GET | `/quiz/modules` | Os 5 módulos com `locked`, `passed` e acertos já registrados |
| POST | `/quiz/modules/:order/start` | Abre uma sessão de 12 questões embaralhadas, **sem gabarito**; 403 `MODULE_LOCKED` se o módulo anterior não foi aprovado |
| POST | `/quiz/sessions/:id/answer` | `{questionId, selected}` → `correct`, `correctIndex`, `explanation`, `gainedXp`, `level`, `newAchievements` |
| POST | `/quiz/sessions/:id/finish` | Encerra (exige as 12 respostas) → `hits`, `percent`, `passed`, `nextModuleUnlocked`, conquistas novas |
| GET | `/users/me/progress` | Nível, XP até o próximo nível, streak e módulos (RF07) |
| GET | `/users/me/badges` | Catálogo de badges com `unlocked` |
| GET | `/users/me/history` | Histórico de pontuação (paginado) |
| PATCH | `/users/me` | Atualiza nome/avatar |
| GET | `/ranking?scope=weekly\|global&limit=` *(público)* | Ranking (RF06) |
| GET | `/ranking/me` | Posição do usuário (semanal e geral) |
| GET | `/badges` *(público)* | Catálogo de badges |
| GET/POST/PATCH | `/notifications`, `/notifications/read-all`, `/notifications/:id/read` | Notificações internas (RF08) |

### Administração (`role = admin`, RF09)
| Método | Rota | Descrição |
|---|---|---|
| GET/POST/GET/PUT/DELETE | `/admin/modules[/:id]` | CRUD de módulos (a exclusão remove em cascata) |
| idem | `/admin/contents[/:id]` | CRUD de conteúdos (`?module=`) |
| idem | `/admin/challenges[/:id]` | CRUD de desafios; o POST aceita `questions[]` |
| POST | `/admin/challenges/:id/questions` | Adiciona questão |
| PUT/DELETE | `/admin/questions/:id` | Edita/remove questão |
| idem | `/admin/badges[/:id]` | CRUD de badges |
| GET | `/admin/users?search=&page=` | Lista usuários |
| PATCH | `/admin/users/:id` | Altera papel / ativa-desativa (encerra sessões) |
| GET | `/admin/reports/overview` | Usuários, ativos 7 dias, XP total, atividade por tipo, alunos por módulo |
| GET | `/admin/reports/challenges` | Taxa de aprovação por quiz e questões mais erradas |
| POST | `/admin/notifications/remind-inactive` | Lembretes (in-app + e-mail) para quem não acessa há N dias |

### Saúde
`GET /health` → `{ status, uptime, mongo, redis }` (503 se o MongoDB estiver fora). Usado pelo Docker e pelo ECS.

## Tempo real (Socket.io)
Conecte-se ao mesmo host da API. O evento `ranking:update` é enviado ao conectar e, depois, a cada pontuação
(agrupado em no máximo 1 envio por segundo), com `{ weekly: [...], global: [...], at }` (top 10).

```js
import { io } from 'socket.io-client';
io('https://api.seudominio.com.br').on('ranking:update', ({ weekly, global }) => { /* atualiza a tela */ });
```

## Segurança
| Requisito (RNF02) | Implementação |
|---|---|
| Autenticação JWT | Acesso de 1 h + refresh de 7 d em **cookies HTTPOnly**; refresh com **rotação** e guarda só o hash (SHA-256); máx. 5 sessões por usuário |
| bcrypt | Senhas com custo 12 (`bcryptjs`, implementação pura do algoritmo bcrypt) |
| Proteção XSS | `helmet` (CSP e demais cabeçalhos), validação com `zod` (entradas desconhecidas são descartadas); a API só devolve JSON |
| Proteção contra injeção | `express-mongo-sanitize` + validação de tipos (testado com payload `{"$gt": ""}`); o TCC cita SQLi, mas o banco é NoSQL — o risco equivalente é a injeção de operadores |
| CSRF | Requisições que alteram estado e usam cookie exigem `X-Requested-With`; CORS restrito às origens de `CORS_ORIGINS` |
| Força bruta / abuso | `express-rate-limit`: 1000 req/15 min por IP (geral) e 30/15 min nas rotas de login/cadastro |
| Enumeração de usuários | Login devolve a mesma mensagem e tempo similar para e-mail inexistente e senha errada |
| Controle de acesso | Papéis `user`/`admin`; módulos e desafios bloqueados validados **no servidor** |
| Segredos | Variáveis de ambiente; em produção, AWS Secrets Manager (ver `infra/`) |

## Rastreabilidade com os requisitos do TCC
| Requisito | Onde está |
|---|---|
| RF01 Cadastro/autenticação (e-mail/senha ou Google) | `auth.controller`, `config/passport` |
| RF02 Módulos de conteúdo | `module.controller`, `content.controller` |
| RF03 Desafios interativos | `challenge.controller` (quiz com correção e feedback imediato, missões) |
| RF04 Pontuação (XP) | `gamification.service`, `Score` |
| RF05 Badges | `gamification.service.checkBadges`, `badge.controller` |
| RF06 Ranking em tempo real | `ranking.service` (Redis) + `sockets/ranking.socket` |
| RF07 Progresso individual | `GET /users/me/progress` |
| RF08 Notificações | `notification.service` (in-app + e-mail) |
| RF09 Painel administrativo | `admin.controller` / `admin.routes` |
| RF10 Interface responsiva | Responsabilidade do front end |
| RNF01 500 usuários simultâneos, < 1 s | Cache/ranking em Redis, pool de 20 conexões, índices; **não validado por teste de carga neste projeto** |
| RNF02 Segurança | Tabela acima |
| RNF03 Disponibilidade 99,5% | `/health`, ECS com health check e reinício automático |
| RNF05 Escalabilidade modular | Camadas controller/service/model; API sem estado (sessão em JWT) permite várias tarefas ECS |

## Testes
```bash
npm test
```
**57 testes (Mocha + Chai)**, todos passando, que **não exigem banco de dados**:
- regras puras de gamificação: níveis, XP por tipo, fuso de Brasília, semana, streak, correção de quiz com limiar de 70%;
- validação dos modelos (incluindo `correctIndex` e XP padrão) e dos índices únicos que garantem a idempotência do XP;
- quiz: banco de 60 questões íntegro, XP só na 1ª vez, aprovação (9/12), liberação em sequência, conquistas, níveis e a jornada perfeita somando exatamente 550 XP;
- API: validação de entrada, 401/403/404, injeção de operadores NoSQL, CSRF, CORS, cabeçalhos do Helmet e `/health`.

**O que ainda NÃO foi testado automaticamente:** os fluxos que gravam no MongoDB (cadastro → XP → badge → ranking, liberação de módulos, relatórios).
O código está escrito, mas eles precisam ser exercitados contra um MongoDB real. O caminho mais rápido: `docker compose up`, `npm run seed` e percorrer os endpoints
O fluxo do `quiz.service` foi exercitado só com modelos simulados em memória (jornada completa: 550 XP, nível 6, 15/15 conquistas), não contra um MongoDB real.
(ou adicionar testes de integração com `mongodb-memory-server`/Testcontainers no CI).

## Deploy na AWS
Conforme a seção 4.4 do TCC (backend em contêineres Docker gerenciados pelo ECS):
1. Crie um repositório **ECR**, construa e envie a imagem: `docker build -t ecolearn-api .`
2. Banco: **MongoDB Atlas** (mais simples) ou DocumentDB; cache: **ElastiCache (Redis)**.
3. Guarde `MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET` no **Secrets Manager**.
4. Registre `infra/ecs-task-definition.json` (substitua os `<...>`) e crie um serviço **Fargate** atrás de um **Application Load Balancer** com HTTPS (a API usa `trust proxy`). Para o Socket.io, habilite *sticky sessions* no ALB (ou use apenas `websocket`).
5. Rode o seed uma vez (`npm run seed`, como tarefa única do ECS ou da sua máquina apontando para o banco).
6. Front end em S3 + CloudFront; ajuste `CORS_ORIGINS`, `FRONTEND_URL` e `COOKIE_SAMESITE=none`.

## Integrando com o front end
O site atual guarda os usuários só na memória do navegador. Para usar esta API:

```js
const API = 'https://api.seudominio.com.br/api/v1';
const call = (path, opts = {}) =>
  fetch(API + path, {
    credentials: 'include',                       // envia/recebe os cookies HTTPOnly
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  }).then((r) => r.json());

await call('/auth/register', { method: 'POST', body: { name, email, password } });
const { modules } = await call('/modules');
const quiz = await call('/challenges/ID');         // questões sem gabarito
const res  = await call('/challenges/ID/submit', { method: 'POST', body: { answers } });
```

## Decisões de projeto e limitações
- **`bcryptjs` em vez de `bcrypt` nativo:** mesmo algoritmo e hashes compatíveis, sem compilação nativa (builds Docker/Alpine mais simples).
- **Streak:** o TCC diz "10 XP por dia consecutivo"; interpretei o bônus como válido **a partir do 2º dia seguido** (o 1º acesso não gera bônus). Para mudar, ajuste `nextStreak` em `src/utils/gamification.js`.
- **Ranking semanal:** semana de segunda a domingo, fuso de Brasília. O Redis é reconstruído a partir do MongoDB na inicialização.
- **Conteúdo educacional:** o seed cria apenas **marcadores de posição** com as quantidades do Quadro 3 do TCC (textos "Conteúdo de exemplo"). O único quiz com perguntas reais é "Gases do Efeito Estufa" (4 questões); os demais quizzes/missões ficam **despublicados** até o admin cadastrar o conteúdo. Os números do wireframe (10 questões, 24 desafios) não existem ainda como dados.
- **Gamificação "exatamente como no TCC":** a regra de nível usada (100 XP por nível) vem da seção 4.6; ela não bate com o wireframe (que mostra "1.240 / 1.500 XP" no nível Guardião Verde). Escolhi seguir o texto.
- **Mídias (vídeo/infográfico):** a API guarda apenas a URL (`mediaUrl`); o upload para o S3 não está implementado.
- **Sem recuperação de senha** (não consta nos requisitos do TCC).
- **Desempenho (RNF01/RNF03):** os números de 320 ms e 99,7% do TCC não foram reproduzidos aqui; é preciso um teste de carga contra o ambiente implantado.
