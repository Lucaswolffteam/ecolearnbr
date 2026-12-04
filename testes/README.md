# Testes da EcoLearn

Esta pasta reúne os roteiros de teste da EcoLearn que temos em arquivo,
citados no TCC e no artigo "Desenvolvimento de uma plataforma web interativa para
educação ambiental" (Seção 4).

## O que está aqui

```
testes/
├── acessibilidade/
│   ├── audit.py                    # primeira auditoria, 26/11/2026 (axe-core 4.14.1, WCAG 2.0/2.1 A e AA)
│   └── axe_resultado_inicial.json  # resultado da primeira auditoria, ANTES das correções
├── seguranca/
│   └── xss.py                      # teste de XSS no ranking e da validação de senha
├── seguranca-servidor/             # verificações do servidor repetidas em 03/12/2026
│   ├── npm-audit.txt
│   ├── eslint-security.txt
│   ├── eslint.config.js            # configuração usada (eslint-plugin-security, regras recomendadas)
│   ├── testes-mocha.txt
│   └── cobertura-c8.txt
└── carga-servidor/                 # teste de carga do servidor, executado em 03/12/2026
    ├── README.md                   # resultados e comparação com o teste de 28/11/2026
    ├── locustfile.py               # roteiro do Locust (reconstruído)
    ├── rodar_teste_carga.ps1       # automação do teste no Windows (RODAR_TESTE.bat)
    ├── resultados-2026-12-03/
    └── resultados-2026-12-03-login-durante-o-teste/
```

- **axe_resultado_inicial.json** é a saída da primeira auditoria (26/11/2026): quatro estados
  da interface, 25 toques na tecla Tab e larguras de 1.280 e 360 px. Ela encontrou problemas
  de contraste de cor. O roteiro da reavaliação de 28/11/2026, feita depois das correções
  (0 violações), não está aqui; o resultado dela está no Apêndice B.5 do TCC.
- Os dois roteiros foram escritos para a versão do site **anterior à ligação com o Firebase**
  e ao banco de 60 perguntas. Na versão atual eles ainda rodam, mas os cadastros de teste
  criam contas reais no projeto Firebase.

## Verificações do servidor repetidas em 03/12/2026

As verificações de segurança e os testes automatizados do servidor foram rodados de novo em
03/12/2026 sobre o código da pasta `backend/` deste repositório (Node.js 22.23, npm 10.9.9,
ESLint 9.39.5 com eslint-plugin-security 3.0.1, Mocha 10.8.2 e c8 10.1.3):

| Verificação | 28/11/2026 (TCC e artigo) | 03/12/2026 (esta pasta) |
|---|---|---|
| npm audit | 0 críticas, 3 altas, 3 moderadas | 0 críticas, 3 altas, 3 moderadas |
| eslint-plugin-security | 0 erros, 13 alertas | 0 erros, 18 avisos (17 de segurança e 1 de comentário de configuração sem uso) |
| Testes automatizados | 39 aprovados | 57 aprovados, 0 falhas |
| Cobertura de linhas (c8) | 57,7% | 58,3% |

Ao que tudo indica, as diferenças vêm do código: a pasta `backend/` publicada já inclui o
quiz de 60 perguntas (por exemplo, `src/services/quiz.service.js` e `test/quiz.test.js`),
que é posterior à versão auditada em 28/11/2026.
O OWASP ZAP não foi repetido, porque exige o servidor em funcionamento com o MongoDB.

Para repetir:

```bash
cd backend
npm ci
npm audit
NODE_ENV=test npx c8 --reporter=text-summary mocha "test/**/*.test.js"
npm i --no-save eslint@9 eslint-plugin-security@3
cp ../testes/seguranca-servidor/eslint.config.js .
npx eslint src
```

## Teste de carga do servidor

O arquivo original do teste de 28/11/2026 e os dados brutos dele não foram guardados. O
`carga-servidor/locustfile.py` foi reconstruído a partir da descrição do teste e **executado
em 03/12/2026** no mesmo computador (Ryzen 7 5700X, 16 GB): 142.219 pedidos, 0 erros,
237,3 pedidos por segundo e percentil 95 de 72 ms, contra 142.568 pedidos, 0 erros,
237,7 pedidos por segundo e 59,9 ms em 28/11/2026. Os detalhes, os dados brutos e as
instruções para repetir estão em `carga-servidor/README.md`.

## Como rodar os testes do site

A partir da raiz do repositório, com Python 3 e Node.js instalados:

```bash
pip install playwright
python -m playwright install chromium
npm install axe-core@4.14.1 --prefix testes/acessibilidade

python testes/acessibilidade/audit.py   # gera testes/acessibilidade/axe_resultado_novo.json
python testes/seguranca/xss.py          # imprime o resultado na tela
```

Os dois roteiros sobem um servidor local com o `index.html` da raiz e abrem o site no
Chromium. Para testar outra cópia do site, passe a pasta como argumento, por exemplo
`python testes/seguranca/xss.py C:\caminho\do\site`.

