import os
import json
import psycopg2
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
conn = psycopg2.connect(os.getenv("DATABASE_URL"))
cur = conn.cursor()

def formatar_lista_ou_texto(valor) -> str:
    if isinstance(valor, list):
        itens = [str(v).strip() for v in valor if v and str(v).strip() != "N/A"]
        return ", ".join(itens) if itens else "Nenhum registro específico"
    if not valor or str(valor).strip() in ["N/A", "/"]:
        return "Nenhum registro específico"
    return str(valor).strip()

def verificar_toxicidade_pet(latin: str, comuns: str) -> bool:
    try:
        res = client.models.generate_content(
            model="gemini-2.5-flash-lite",
            contents=f"A planta '{latin}' ({comuns}) é tóxica para cães ou gatos se ingerida? Responda APENAS 'SIM' ou 'NAO'."
        )
        return "SIM" in (res.text or "").upper()
    except Exception:
        return True  # Por precaução, assume tóxica se falhar

def gerar_embedding(texto: str) -> list[float]:
    res = client.models.embed_content(
        model="gemini-embedding-001",
        contents=texto,
        config=types.EmbedContentConfig(output_dimensionality=768),
    )
    return res.embeddings[0].values

with open("house_plants.json", "r", encoding="utf-8") as f:
    plantas = json.load(f)

especies_agrupadas = {}
for p in plantas:
    latin = (p.get("latin") or "").strip()
    if not latin:
        continue
    if latin not in especies_agrupadas:
        especies_agrupadas[latin] = p
    else:
        comuns_existentes = set(especies_agrupadas[latin].get("common") or [])
        comuns_novos = set(p.get("common") or [])
        especies_agrupadas[latin]["common"] = list(comuns_existentes | comuns_novos)

print(f"Indexando {len(especies_agrupadas)} espécies únicas no Neon...")

for latin, p in especies_agrupadas.items():
    comuns = formatar_lista_ou_texto(p.get("common"))
    pragas = formatar_lista_ou_texto(p.get("insects"))
    doencas = formatar_lista_ou_texto(p.get("diseases"))
    tmin = p.get("tempmin", {}).get("celsius", "N/A")
    tmax = p.get("tempmax", {}).get("celsius", "N/A")
    toxica = verificar_toxicidade_pet(latin, comuns)
    status_pet = "Tóxica para cães e gatos" if toxica else "Segura (não tóxica) para cães e gatos"

    conteudo = (
        f"Espécie científica: {latin} (Família: {p.get('family', 'N/A')}). "
        f"Nomes populares: {comuns}. "
        f"Temperatura ideal: {tmin}°C a {tmax}°C. "
        f"Luz ideal: {p.get('ideallight', 'N/A')} (Tolerada: {p.get('toleratedlight', 'N/A')}). "
        f"Rega recomendada: {p.get('watering', 'N/A')}. "
        f"Pragas comuns: {pragas}. Doenças comuns: {doencas}. "
        f"Segurança para pets: {status_pet}."
    )

    vetor = gerar_embedding(conteudo)

    cur.execute(
        """
        INSERT INTO base_conhecimento_botanico (especie, categoria, toxica_pets, conteudo, embedding)
        VALUES (%s, %s, %s, %s, %s)
        """,
        (latin, p.get("category", "geral"), toxica, conteudo, vetor)
    )
    print(f"OK: {latin} | Tóxica pets: {toxica}")

conn.commit()
cur.close()
conn.close()
print("Carga concluída no Neon!")