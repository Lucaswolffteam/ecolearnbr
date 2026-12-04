# Teste de carga do servidor

Roteiro do Locust (`locustfile.py`) e resultados da repetição do teste de carga, feita em
**03/12/2026** no mesmo computador do teste de 28/11/2026 descrito no TCC e no artigo.

O `locustfile.py` foi reconstruído a partir da descrição do teste de 28/11/2026, porque o
arquivo original não foi guardado. Os dados brutos do teste de 28/11/2026 também não estão
aqui; os números dele estão no TCC (Apêndice B.1) e no artigo (Tabela 1).

## Ambiente

- AMD Ryzen 7 5700X (8 núcleos, 16 threads), 16 GB de RAM, Windows 11 Pro
- Docker 29.9.3 (16 CPUs e 7,7 GB disponíveis para os contêineres)
- API, MongoDB 7 e Redis 7 pelo `docker-compose.yml` da pasta `backend/`,
  com `NODE_ENV=test` para desligar o limitador de requisições (toda a carga sai de um único IP)
- Locust 2.47.0 em contêiner (`locustio/locust:2.47.0`), na mesma máquina
- 500 usuários, subida de 60 s (8,33 por segundo), 10 minutos, espera de 1 a 3 s

## Resultado principal: `resultados-2026-12-03/`

Contas criadas e login feito **antes** da medição (como no teste de 28/11/2026).

| Ação | Pedidos | Erros | Pedidos/s | Mediana (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|
| Ver módulos | 47.576 | 0 | 79,4 | 15 | 57 |
| Responder quiz | 46.908 | 0 | 78,3 | 26 | 99 |
| Ver ranking | 46.735 | 0 | 78,0 | 11 | 45 |
| Abrir um módulo | 500 | 0 | 0,8 | 52 | 110 |
| Abrir o quiz | 500 | 0 | 0,8 | 61 | 140 |
| **Total** | **142.219** | **0** | **237,3** | **17** | **72** |

Maior tempo individual: 596 ms. O percentil 95 corrente calculado pelo Locust a cada
segundo nunca passou de 1 s (pico de 300 ms, aos 60 s de teste, no fim da subida).
A API usou em média 91% de um núcleo de CPU; o MongoDB, 33%.

Comparação com o teste de 28/11/2026 (Tabela 1 do artigo):

| | 28/11/2026 | 03/12/2026 |
|---|---:|---:|
| Pedidos atendidos | 142.568 | 142.219 |
| Erros | 0 | 0 |
| Pedidos por segundo | 237,7 | 237,3 |
| Mediana (ms) | 13,3 | 17 |
| Percentil 95 (ms) | 59,9 | 72 |
| Maior tempo (ms) | 1.840 | 596 |
| Janelas com p95 acima de 1 s | 1 | 0 |

A vazão e a ausência de erros se repetiram. Os tempos ficaram um pouco maiores (cerca de 20%
no p95), o que é esperado porque o código da pasta `backend/` publicada é mais novo que o
testado em 28/11/2026 (inclui o quiz de 60 perguntas). Observação: o Locust arredonda os
percentis acima de 100 ms para dois algarismos (110, 140), enquanto os valores de 28/11/2026
foram calculados a partir do registro de cada requisição.

## Resultado complementar: `resultados-2026-12-03-login-durante-o-teste/`

Mesmo teste, mas cada usuário faz o login ao entrar, durante a subida de 60 s
(sem o arquivo `tokens.json`). Os 500 logins simultâneos tiveram mediana de **84 s**
(p95 de 110 s), porque a conferência da senha (bcrypt, custo 12) ocupa a CPU da API.
Nesse intervalo, as demais ações também ficaram lentas (p95 acima de 1 s até cerca de 135 s de
teste); depois, o p95 corrente não passou de 250 ms.
Total: 119.602 pedidos, 0 erros, 199,5 pedidos/s. É o mesmo efeito observado em 28/11/2026
com 507 cadastros simultâneos (mediana de 88,6 s).

## Arquivos de cada pasta

- `locust_stats.csv`: estatísticas por ação e totais
- `locust_stats_history.csv`: série a cada segundo (percentis correntes e usuários ativos)
- `locust_failures.csv` e `locust_exceptions.csv`: falhas e exceções (vazios = nenhuma)
- `locust_relatorio.html`: relatório do Locust, com gráficos
- `docker_stats.csv`: CPU e memória dos contêineres a cada 5 s
- `ambiente.txt`: máquina, versões, commit usado e comando

## Como repetir

No Windows, com Docker Desktop e Git: dê dois cliques em `RODAR_TESTE.bat`. O script
`rodar_teste_carga.ps1` baixa o repositório, sobe o servidor, cria as contas e os tokens,
roda o teste e grava tudo em `Downloads\ecolearn-carga\resultados`.

Em qualquer sistema, a partir da raiz do repositório:

```bash
cd backend
# no docker-compose.yml, troque NODE_ENV: development por NODE_ENV: test
docker compose up -d --build
docker compose exec api npm run seed
cd ..
pip install locust==2.47.0 requests
python testes/carga-servidor/locustfile.py criar-contas --host http://localhost:3000
locust -f testes/carga-servidor/locustfile.py --headless -u 500 -r 8.33 -t 10m \
       --host http://localhost:3000 --csv locust --csv-full-history --html locust_relatorio.html
```

Para repetir o cenário com login durante o teste, apague `testes/carga-servidor/tokens.json`
antes de rodar o Locust.
