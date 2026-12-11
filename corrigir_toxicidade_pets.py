import os
import json
import time
import psycopg2
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
conn = psycopg2.connect(os.getenv("DATABASE_URL"))
cur = conn.cursor()

MODELOS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3-flash",
    "gemini-3.5-flash-lite",
]

class ItemToxicidade(BaseModel):
    id: int
    especie: str
    toxica_pets: bool

class LoteToxicidade(BaseModel):
    resultados: list[ItemToxicidade]

def classificar_lote(prompt: str) -> dict:
    for tentativa in range(6):
        modelo = MODELOS[tentativa % len(MODELOS)]
        try:
            res = client.models.generate_content(
                model=modelo,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=LoteToxicidade,
                ),
            )
            return json.loads(res.text)
        except Exception as e:
            print(f"[Aviso] Falha com {modelo} ({e}). Tentando novamente em 4s...")
            time.sleep(4)
    raise RuntimeError("Todos os modelos falharam após 6 tentativas.")

# Retoma a partir do ID 31 (os 30 primeiros já foram salvos)
cur.execute("SELECT id, especie, conteudo FROM base_conhecimento_botanico WHERE id > 30 ORDER BY id")
registros = cur.fetchall()

TAMANHO_LOTE = 30

for i in range(0, len(registros), TAMANHO_LOTE):
    lote = registros[i:i + TAMANHO_LOTE]
    lista_prompt = "\n".join([f"- ID {r[0]}: {r[1]}" for r in lote])

    prompt = (
        "Classifique com rigor veterinário (base ASPCA) se cada planta abaixo é tóxica "
        "para cães ou gatos se ingerida (toxica_pets = true se tóxica, false se segura/não tóxica).\n\n"
        f"{lista_prompt}"
    )

    dados = classificar_lote(prompt)
    mapa_conteudo = {r[0]: r[2] for r in lote}

    for item in dados["resultados"]:
        novo_status = (
            "Tóxica para cães e gatos"
            if item["toxica_pets"]
            else "Segura (não tóxica) para cães e gatos"
        )
        conteudo_antigo = mapa_conteudo[item["id"]]
        conteudo_atualizado = conteudo_antigo.replace(
            "Segurança para pets: Tóxica para cães e gatos.",
            f"Segurança para pets: {novo_status}."
        )

        cur.execute(
            """
            UPDATE base_conhecimento_botanico
            SET toxica_pets = %s, conteudo = %s
            WHERE id = %s
            """,
            (item["toxica_pets"], conteudo_atualizado, item["id"])
        )
        print(f"ID {item['id']:03d} | {item['especie']} -> Tóxica: {item['toxica_pets']}")

    conn.commit()
    time.sleep(2)

# Placar final direto do banco
cur.execute("SELECT toxica_pets, COUNT(*) FROM base_conhecimento_botanico GROUP BY toxica_pets")
resumo = dict(cur.fetchall())

cur.close()
conn.close()
print(f"\nConcluído! Tóxicas: {resumo.get(True, 0)} | Seguras (Pet friendly): {resumo.get(False, 0)}")