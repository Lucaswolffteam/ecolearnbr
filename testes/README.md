# Testes da EcoLearn

Esta pasta reúne os roteiros de teste do site da EcoLearn que ainda temos em arquivo,
citados no TCC e no artigo "Desenvolvimento de uma plataforma web interativa para
educação ambiental" (Seção 4).

## O que está aqui

```
testes/
├── acessibilidade/
│   ├── audit.py                    # primeira auditoria, 26/11/2026 (axe-core 4.14.1, WCAG 2.0/2.1 A e AA)
│   └── axe_resultado_inicial.json  # resultado da primeira auditoria, ANTES das correções
└── seguranca/
    └── xss.py                      # teste de XSS no ranking e da validação de senha
```

- **axe_resultado_inicial.json** é a saída da primeira auditoria (26/11/2026): quatro estados
  da interface, 25 toques na tecla Tab e larguras de 1.280 e 360 px. Ela encontrou problemas
  de contraste de cor. O roteiro da reavaliação de 28/11/2026, feita depois das correções
  (0 violações), não está aqui; o resultado dela está no Apêndice B.5 do TCC.
- Os dois roteiros foram escritos para a versão do site **anterior à ligação com o Firebase**
  e ao banco de 60 perguntas. Na versão atual eles ainda rodam, mas os cadastros de teste
  criam contas reais no projeto Firebase.

## O que não está aqui

O roteiro do Locust e os dados brutos do teste de carga do servidor (28/11/2026), além dos
relatórios do npm audit, do eslint-plugin-security e do OWASP ZAP, **não estão neste
repositório**. Os resultados desses testes estão descritos nos apêndices do TCC.

## Como rodar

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

## Testes automatizados do servidor

```bash
cd backend
npm ci
npm test
```
