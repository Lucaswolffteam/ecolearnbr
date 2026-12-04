"""Teste de carga do servidor da EcoLearn (pasta backend/, versão 1.0.0) com o Locust.

ATENÇÃO: este roteiro foi RECONSTRUÍDO em 03/12/2026 a partir da descrição do teste de
28/11/2026 (TCC, Seção 5.4 e Apêndice B.1; artigo, Seção 4.2) e conferido contra o código
das rotas. O arquivo original do teste de 28/11/2026 não está no repositório.
Executado em 03/12/2026 no mesmo computador do teste original: os resultados estão em
resultados-2026-12-03/ e são comparados com o teste de 28/11/2026 no README.md desta pasta.

Preparação (fora da medição): o comando "criar-contas" cria as 500 contas e faz o login de
cada uma, no máximo 4 ao mesmo tempo, e guarda os tokens em tokens.json (válidos por 1 hora).

Fluxo de cada usuário virtual:
  1. usa o token da sua conta (sem tokens.json, entra com POST /api/v1/auth/login);
  2. abre uma vez o Módulo 1 (GET /api/v1/modules/:id) e o seu quiz (GET /api/v1/challenges/:id);
  3. repete até o fim do teste: lista os módulos (GET /api/v1/modules), responde ao quiz
     (POST /api/v1/challenges/:id/submit) e consulta o ranking (GET /api/v1/ranking),
     com espera aleatória de 1 a 3 s entre as etapas.

Passo a passo (a partir da raiz do repositório):
  cd backend && docker compose up -d --build && docker compose exec api npm run seed && cd ..
  pip install locust==2.47.0 requests
  python testes/carga-servidor/locustfile.py criar-contas --host http://localhost:3000
  locust -f testes/carga-servidor/locustfile.py --headless -u 500 -r 8.33 -t 10m \
         --host http://localhost:3000 --csv locust --csv-full-history --html locust_relatorio.html

Limitador de requisições: toda a carga sai de um único IP, e o limitador
(src/middlewares/rateLimit.js) só é desligado quando NODE_ENV=test. Para o teste, troque
NODE_ENV: development por NODE_ENV: test no docker-compose.yml antes de subir o servidor.
"""
import itertools
import json
import random
import sys
from pathlib import Path

from locust import HttpUser, between, task

N_CONTAS = 500
SENHA = "CargaEco#2026"
EMAIL = "carga{:03d}@ecolearn.test"
_contador = itertools.count()
TOKENS = Path(__file__).with_name("tokens.json")
_tokens = json.loads(TOKENS.read_text()) if TOKENS.exists() else None


class Estudante(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        n = next(_contador) % N_CONTAS
        if _tokens:
            token = _tokens[n]
        else:
            r = self.client.post(
                "/api/v1/auth/login?delivery=body",
                json={"email": EMAIL.format(n), "password": SENHA},
                name="POST /api/v1/auth/login",
            )
            r.raise_for_status()
            token = r.json()["tokens"]["accessToken"]
        self.client.headers["Authorization"] = f"Bearer {token}"

        mods = self.client.get("/api/v1/modules", name="GET /api/v1/modules").json()["modules"]
        modulo1 = min(mods, key=lambda m: m.get("order", 99))
        mod_id = modulo1.get("id") or modulo1.get("_id")  # a lista de módulos devolve o campo "id"
        det = self.client.get(f"/api/v1/modules/{mod_id}", name="GET /api/v1/modules/:id").json()
        quiz = next(c for c in det["challenges"] if c["type"] == "quiz" and not c.get("locked"))
        self.quiz_id = quiz["_id"]
        q = self.client.get(f"/api/v1/challenges/{self.quiz_id}", name="GET /api/v1/challenges/:id").json()
        self.perguntas = [(p["_id"], len(p.get("options", [])) or 4) for p in q["questions"]]

    @task
    def ciclo(self):
        self.client.get("/api/v1/modules", name="GET /api/v1/modules")
        self.wait()
        respostas = [{"questionId": qid, "selected": random.randrange(min(n, 6))} for qid, n in self.perguntas]
        self.client.post(
            f"/api/v1/challenges/{self.quiz_id}/submit",
            json={"answers": respostas},
            name="POST /api/v1/challenges/:id/submit",
        )
        self.wait()
        self.client.get("/api/v1/ranking", name="GET /api/v1/ranking")


def criar_contas(host):
    """Cria as 500 contas e faz o login de cada uma, no máximo 4 ao mesmo tempo (fora da medição)."""
    from concurrent.futures import ThreadPoolExecutor

    import requests

    def cria(n):
        r = requests.post(
            f"{host}/api/v1/auth/register",
            json={"name": f"Carga {n:03d}", "email": EMAIL.format(n), "password": SENHA},
            timeout=300,
        )
        return r.status_code

    def entra(n):
        r = requests.post(
            f"{host}/api/v1/auth/login?delivery=body",
            json={"email": EMAIL.format(n), "password": SENHA},
            timeout=300,
        )
        r.raise_for_status()
        return r.json()["tokens"]["accessToken"]

    with ThreadPoolExecutor(max_workers=4) as ex:
        codigos = list(ex.map(cria, range(N_CONTAS)))
        print({c: codigos.count(c) for c in set(codigos)}, "(201 = criada, 409 = já existia)")
        tokens = list(ex.map(entra, range(N_CONTAS)))
    TOKENS.write_text(json.dumps(tokens))
    print(len(tokens), "tokens salvos em", TOKENS)


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "criar-contas":
    host = sys.argv[sys.argv.index("--host") + 1] if "--host" in sys.argv else "http://localhost:3000"
    criar_contas(host)
