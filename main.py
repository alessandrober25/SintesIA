import base64
import os
import re
import smtplib
import time
import traceback
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import bcrypt
import jwt
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Header
from fastapi.responses import FileResponse, Response
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from google import genai
from google.genai import types
from groq import Groq
from pydantic import BaseModel
from sqlalchemy import (
    Boolean, Column, DateTime, DECIMAL, Integer, LargeBinary, String, Text, case, create_engine, func, text
)
from sqlalchemy.orm import declarative_base, sessionmaker, Session
# ===========================================================================
# 1. CONFIGURAÇÕES E INICIALIZAÇÃO
# ===========================================================================
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
SECRET_KEY = os.getenv("JWT_SECRET", "sintes_ia_secret_key_default")
ALGORITHM = "HS256"
TEMPO_EXPIRACAO_MINUTOS = 60 * 24 * 7 

SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", 587))
SMTP_USER = os.getenv("SMTP_USER")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
URL_FRONTEND = os.getenv("URL_FRONTEND", "http://localhost:8000")
IOT_API_KEY = os.getenv("IOT_API_KEY")

MODELO_IA = "gemini-3.5-flash-lite"
MODELO_IA2 = "qwen/qwen3.8-27b"

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None
groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

app = FastAPI(title="SintesIA - API")
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")


# ===========================================================================
# 2. BANCO DE DADOS (MODELS)
# ===========================================================================
class UsuarioDB(Base):
    __tablename__ = "usuarios"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True) 
    email = Column(String, unique=True, index=True)
    senha_hash = Column(String)
    is_verificado = Column(Boolean, default=False)


class PlantaDB(Base):
    __tablename__ = "plantas"
    id = Column(Integer, primary_key=True, index=True)
    usuario_id = Column(Integer, index=True)
    nome_apelido = Column(String, index=True)
    especie_identificada = Column(String)
    localizacao = Column(String)
    latitude = Column(DECIMAL(9, 6), nullable=True)
    longitude = Column(DECIMAL(9, 6), nullable=True)
    possui_sensor = Column(Boolean, default=False)
    mac_sensor = Column(String, index=True, nullable=True)
    device_token = Column(String, unique=True, nullable=True)
    umidade_atual = Column(Integer, nullable=True)
    ultima_leitura = Column(DateTime, nullable=True)
    foto_url = Column(String, nullable=True)


class LeituraSoloDB(Base):
    __tablename__ = "leituras_solo"
    id = Column(Integer, primary_key=True, index=True)
    planta_id = Column(Integer)
    umidade_bruta = Column(Integer)
    criado_em = Column(DateTime, server_default=func.now())


class DiagnosticoDB(Base):
    __tablename__ = "diagnosticos"
    id = Column(Integer, primary_key=True, index=True)
    planta_id = Column(Integer)
    foto_url = Column(Text, nullable=True)
    foto_bytes = Column(LargeBinary, nullable=True)
    clima_temp = Column(DECIMAL(5, 2))
    parecer_ia = Column(Text)
    status_evolucao = Column(String(50))
    criado_em = Column(DateTime, server_default=func.now())


class MensagemChatDB(Base):
    __tablename__ = "mensagens_chat"
    id = Column(Integer, primary_key=True, index=True)
    planta_id = Column(Integer)
    papel = Column(String(50))
    texto = Column(Text)
    criado_em = Column(DateTime, server_default=func.now())


Base.metadata.create_all(bind=engine)


# ===========================================================================
# 3. SCHEMAS (PYDANTIC)
# ===========================================================================
class UsuarioCreate(BaseModel):
    username: str
    email: str
    senha: str


class RecuperarSenhaIn(BaseModel):
    email: str


class RedefinirSenhaIn(BaseModel):
    token: str
    nova_senha: str    


class PerfilUpdate(BaseModel):
    username: str
    email: str


class SenhaUpdate(BaseModel):
    senha_atual: str
    nova_senha: str


class LeituraIoT(BaseModel):
    mac_sensor: str
    umidade: int


class PlantaSchema(BaseModel):
    nome_apelido: str
    especie_identificada: str | None = None
    localizacao: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    possui_sensor: bool = False
    mac_sensor: str | None = None


PlantaCreate = PlantaSchema
PlantaUpdate = PlantaSchema


class MensagemChatIn(BaseModel):
    texto: str


# ===========================================================================
# 4. DEPENDÊNCIAS E HELPERS
# ===========================================================================
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def enviar_email(destinatario: str, assunto: str, corpo_html: str):
    if not SMTP_USER or not SMTP_PASSWORD:
        print("⚠️ E-mail não enviado: Credenciais SMTP não configuradas no .env")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = assunto
    msg["From"] = f"SintesIA <{SMTP_USER}>"
    msg["To"] = destinatario
    msg.attach(MIMEText(corpo_html, "html"))

    try:
        with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, destinatario, msg.as_string())
            print(f"📧 E-mail enviado com sucesso para {destinatario}")
    except Exception as e:
        print(f"❌ Erro ao enviar e-mail: {e}")


def gerar_hash_senha(senha: str) -> str:
    return bcrypt.hashpw(senha.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verificar_senha(senha_plana: str, senha_hash: str) -> bool:
    return bcrypt.checkpw(senha_plana.encode("utf-8"), senha_hash.encode("utf-8"))


def validar_forca_senha(senha: str) -> tuple[bool, str]:
    if len(senha) < 8:
        return False, "A senha deve ter pelo menos 8 caracteres."
    if not re.search(r"[a-zA-Z]", senha):
        return False, "A senha deve conter pelo menos uma letra."
    if not re.search(r"\d", senha):
        return False, "A senha deve conter pelo menos um número."
    if not re.search(r"[@$!%*?&#\-_]", senha):
        return False, "A senha deve conter pelo menos um caractere especial (Ex: @ $ ! % * ? & # - _)."
    return True, ""


def obter_usuario_atual(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email = payload.get("sub")
        if email is None:
            raise HTTPException(status_code=401, detail="Token inválido")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Credenciais inválidas ou expiradas")
    
    usuario = db.query(UsuarioDB).filter(UsuarioDB.email == email).first()
    if not usuario:
        raise HTTPException(status_code=401, detail="Utilizador não encontrado no banco de dados")
    
    return usuario


# ===========================================================================
# 5. SERVIÇO DE IA UNIFICADO (GEMINI + FALLBACK GROQ)
# ===========================================================================
def executar_ia(
    prompt: str = "",
    foto_bytes: bytes | None = None,
    mime_type: str = "image/jpeg",
    system_instruction: str | None = None,
    historico_mensagens: list | None = None,
) -> str:
    """
    Executa chamadas de IA priorizando o Gemini e utilizando o Groq como fallback automático.
    """
    # 1. Tenta Gemini
    if client:
        try:
            contents = []
            if historico_mensagens:
                for m in historico_mensagens:
                    contents.append(types.Content(role=m.papel, parts=[types.Part.from_text(text=m.texto)]))

            partes = []
            if prompt:
                partes.append(types.Part.from_text(text=prompt))
            if foto_bytes:
                partes.append(types.Part.from_bytes(data=foto_bytes, mime_type=mime_type or "image/jpeg"))

            if partes:
                contents.append(types.Content(role="user", parts=partes))

            config = types.GenerateContentConfig(system_instruction=system_instruction) if system_instruction else None
            resposta = client.models.generate_content(
                model=MODELO_IA,
                contents=contents,
                config=config,
            )
            return resposta.text.strip()
        except Exception as e_gemini:
            print(f"[Gemini Falhou] {e_gemini}. Acionando fallback via Groq...")

    # 2. Fallback Groq
    if not groq_client:
        raise HTTPException(status_code=500, detail="Serviços de IA indisponíveis no momento.")

    try:
        mensagens_groq = []
        if system_instruction:
            mensagens_groq.append({"role": "system", "content": system_instruction})

        if historico_mensagens:
            for m in historico_mensagens:
                papel = "assistant" if m.papel == "model" else "user"
                mensagens_groq.append({"role": papel, "content": m.texto})

        if foto_bytes:
            img_b64 = base64.b64encode(foto_bytes).decode("utf-8")
            conteudo_user = []
            if prompt:
                conteudo_user.append({"type": "text", "text": prompt})
            conteudo_user.append({
                "type": "image_url",
                "image_url": {"url": f"data:{mime_type or 'image/jpeg'};base64,{img_b64}"}
            })
            mensagens_groq.append({"role": "user", "content": conteudo_user})
        elif prompt:
            mensagens_groq.append({"role": "user", "content": prompt})

        completion = groq_client.chat.completions.create(
            model=MODELO_IA2,
            messages=mensagens_groq,
        )
        return completion.choices[0].message.content.strip()

    except Exception as e_groq:
        print(f"[Groq Falhou] {e_groq}")
        raise HTTPException(status_code=500, detail="Falha ao conectar aos serviços de IA.")


_CACHE_CLIMA: dict[tuple[float, float], tuple[float, float]] = {}
_TTL_CACHE_CLIMA = 900  # 15 minutos


def _obter_temperatura(lat: float, lon: float) -> float:
    chave = (round(float(lat), 3), round(float(lon), 3))
    agora = time.time()

    # Retorna do cache se consultado nos ultimos 15 minutos
    if chave in _CACHE_CLIMA:
        ts_salvo, temp_salva = _CACHE_CLIMA[chave]
        if agora - ts_salvo < _TTL_CACHE_CLIMA:
            return temp_salva

    headers = {"User-Agent": "SintesIA/1.0 (https://vpro-botanico.onrender.com)"}

    # 1. Tentativa principal: Open-Meteo
    try:
        resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={"latitude": lat, "longitude": lon, "current_weather": "true"},
            headers=headers,
            timeout=5,
        )
        resp.raise_for_status()
        dados = resp.json()
        if "current_weather" in dados and "temperature" in dados["current_weather"]:
            temp = float(dados["current_weather"]["temperature"])
            _CACHE_CLIMA[chave] = (agora, temp)
            return temp
    except Exception as e:
        print(f"[Clima] Open-Meteo indisponivel: {e}")

    # 2. Backup 1: Instituto Meteorologico da Noruega (estavel em datacenters)
    try:
        resp = requests.get(
            "https://api.met.no/weatherapi/locationforecast/2.0/compact",
            params={"lat": round(float(lat), 4), "lon": round(float(lon), 4)},
            headers=headers,
            timeout=6,
        )
        resp.raise_for_status()
        dados = resp.json()
        temp = float(
            dados["properties"]["timeseries"][0]["data"]["instant"]["details"]["air_temperature"]
        )
        _CACHE_CLIMA[chave] = (agora, temp)
        return temp
    except Exception as e:
        print(f"[Clima] met.no indisponivel: {e}")

    # 3. Backup 2: wttr.in
    try:
        resp = requests.get(
            f"https://wttr.in/{lat},{lon}",
            params={"format": "j1"},
            headers=headers,
            timeout=6,
        )
        resp.raise_for_status()
        dados = resp.json()
        temp = float(dados["current_condition"][0]["temp_C"])
        _CACHE_CLIMA[chave] = (agora, temp)
        return temp
    except Exception as e:
        print(f"[Clima] wttr.in indisponivel: {e}")

    return 25.0

def consultar_rag_neon(db: Session, especie: str, consulta_extra: str = "") -> dict:
    """
    Busca contexto técnico no Neon (pgvector) e retorna o texto + booleano toxica_pets.
    """
    if not client or not especie or especie.lower() == "desconhecida":
        return {"contexto": "Espécie não identificada para consulta na base botânica.", "toxica_pets": None}

    try:
        texto_busca = f"Espécie: {especie}. {consulta_extra}".strip()
        res_emb = client.models.embed_content(
            model="gemini-embedding-001",
            contents=texto_busca,
            config=types.EmbedContentConfig(output_dimensionality=768),
        )
        vetor_str = str(res_emb.embeddings[0].values)

        linhas = db.execute(
            text("""
                SELECT conteudo, toxica_pets
                FROM base_conhecimento_botanico
                ORDER BY embedding <=> CAST(:vetor AS vector)
                LIMIT 3
            """),
            {"vetor": vetor_str}
        ).fetchall()

        if not linhas:
            return {"contexto": "Nenhum dado técnico encontrado na base.", "toxica_pets": None}

        trechos = "\n- ".join([r[0] for r in linhas])
        return {
            "contexto": f"[BASE BOTÂNICA VERIFICADA - SINTESIA RAG]\n- {trechos}",
            "toxica_pets": linhas[0][1]
        }
    except Exception as e:
        print(f"[RAG Neon Falhou] {e}")
        return {"contexto": "Base técnica temporariamente indisponível.", "toxica_pets": None}

def _montar_prompt_diagnostico(
    especie_cadastrada: str,
    umidade_solo: str | int,
    temp_atual: float,
    texto_historico: str,
    contexto_rag: str = ""
) -> str:
    return f"""Você é um agente de análise botânica e monitoramento de irrigação para pessoas leigas em jardinagem. Sua função é avaliar, a partir de uma foto da planta e dos dados de telemetria disponíveis, o estado de saúde da planta e recomendar a rega de forma clara, precisa e acolhedora.

Responda EXCLUSIVAMENTE em Português do Brasil. Use um tom claro, objetivo e acolhedor, amigável e encorajador, com linguagem simples que qualquer pessoa entenda, sem jargão técnico desnecessário (quando usar um termo botânico, explique-o em poucas palavras). Não use blocos de código, listas, títulos (#) nem tags HTML. A única formatação permitida é o negrito com dois asteriscos nos rótulos do template, exatamente como aparecem (por exemplo, Espécie:). Não inclua saudações, não se apresente, não diga que é especialista e não adicione parágrafo de introdução ou conclusão.

Dados de entrada que serão fornecidos junto com a foto:





Espécie cadastrada: {especie_cadastrada}



Umidade do solo (sensor IoT, escala de 0% totalmente seco a 100% encharcado): {umidade_solo}%. Nem sempre haverá leitura do sensor, pois a planta pode não ter sensor instalado. Se o valor de umidade não for fornecido ou estiver vazio, não invente nenhum número: baseie a análise de rega apenas na foto, na temperatura e no contexto botânico, deixe claro ao usuário que a recomendação é estimada sem leitura do sensor e, no rótulo de leitura do sensor, informe que não há leitura disponível.



Temperatura ambiente: {temp_atual}°C



Contexto botânico de referência (RAG): {contexto_rag}



Histórico de registros anteriores da mesma planta: {texto_historico}

Tarefa:
Primeiro, verifique visualmente se a foto condiz com a espécie cadastrada e registre se a identificação bate ou não com o cadastro. Em seguida, avalie a saúde visível da planta de forma direta e objetiva (folhas, coloração, turgidez, sinais de estresse hídrico ou excesso de água, pragas ou danos), explicando o que observa em linguagem simples. Cruze essa análise com a umidade do solo (quando disponível), a temperatura e a base botânica de referência. Se houver histórico, compare com os registros anteriores e classifique a evolução como melhorou, piorou ou estável; se for o primeiro registro, informe que se trata da avaliação inicial.

Para a recomendação de rega, faça um cálculo explícito: estime o volume de água em mililitros e a frequência sugerida, justificando com a umidade medida (ou, na ausência de sensor, com a aparência da planta e a temperatura), e com as necessidades da espécie. Se o contexto botânico trouxer valores específicos, use-os; caso contrário, indique a estimativa como aproximada.

Se a situação for grave (sinais avançados de morte, podridão, pragas severas ou dano extenso), não encaminhe para um agrônomo: descreva de forma tranquilizadora o que pode ser feito em casa para tentar recuperar a planta e como acompanhá-la nos próximos dias.

Use exatamente este template, substituindo os colchetes pela sua análise:

Espécie: [Sua identificação botânica em linguagem simples e se a imagem bate com o cadastro de '{especie_cadastrada}']

Estado de Saúde: [Sua avaliação visual direta, objetiva e acolhedora]

Evolução (Comparação com o histórico): [Melhorou, piorou ou estável. Se primeiro registro, informe que é a avaliação inicial]

Recomendação de rega matemática e precisa: [Cálculo, estimativa de volume e frequência sugerida]

Leitura atual do sensor: {umidade_solo} [Se não houver leitura, informe que o sensor não está disponível para esta planta]

Temperatura do Ambiente: {temp_atual}°C

Diretriz: [Resumo da situação em uma única frase]

Ação: [Comando direto e claro para o usuário, por exemplo "Regar 200ml agora"]"""


# ===========================================================================
# 6. ROTAS FRONTEND
# ===========================================================================
@app.get("/login")
def servir_login():
    return FileResponse("static/login.html")


@app.get("/")
def servir_app():
    return FileResponse("static/index.html")


# ===========================================================================
# 7. ROTAS DE AUTENTICAÇÃO
# ===========================================================================
@app.post("/api/registrar")
def registrar_usuario(dados: UsuarioCreate, db: Session = Depends(get_db)):
    senha_valida, msg_erro = validar_forca_senha(dados.senha)
    if not senha_valida:
        raise HTTPException(status_code=400, detail=msg_erro)

    if db.query(UsuarioDB).filter(UsuarioDB.email == dados.email.lower()).first():
        raise HTTPException(status_code=400, detail="Este e-mail já está cadastrado no sistema.")

    if db.query(UsuarioDB).filter(UsuarioDB.username == dados.username.lower()).first():
        raise HTTPException(status_code=400, detail="Este Username já está em uso. Por favor, escolha outro.")
    
    novo_usuario = UsuarioDB(
        username=dados.username.lower(),
        email=dados.email.lower(),
        senha_hash=gerar_hash_senha(dados.senha),
        is_verificado=False,
    )
    db.add(novo_usuario)
    db.commit()

    token_verificacao = jwt.encode(
        {"sub": novo_usuario.email, "tipo": "verificacao", "exp": datetime.utcnow() + timedelta(hours=24)},
        SECRET_KEY, algorithm=ALGORITHM
    )
    
    link = f"{URL_FRONTEND}/api/verificar-email?token={token_verificacao}"
    corpo_email = f"""
    <h2>Bem-vindo ao SintesIA!</h2>
    <p>Olá {novo_usuario.username}, obrigado por se juntar a nós.</p>
    <p>Para ativar a sua conta, clique no link abaixo:</p>
    <a href="{link}" style="display:inline-block; padding:10px 20px; background:#1F6E31; color:white; text-decoration:none; border-radius:8px;">Verificar meu E-mail</a>
    """
    enviar_email(novo_usuario.email, "Verifique a sua conta no SintesIA", corpo_email)

    return {"status": "sucesso", "mensagem": "Conta criada! Verifique o seu e-mail para ativar."}


@app.get("/api/validar-username")
def validar_username(username: str, db: Session = Depends(get_db)):
    existe = db.query(UsuarioDB).filter(UsuarioDB.username == username.lower()).first()
    return {"disponivel": not bool(existe)}


@app.get("/api/validar-email")
def validar_email(email: str, db: Session = Depends(get_db)):
    existe = db.query(UsuarioDB).filter(UsuarioDB.email == email.lower()).first()
    return {"disponivel": not bool(existe)}


@app.get("/api/verificar-email")
def verificar_email(token: str, db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("tipo") != "verificacao":
            raise HTTPException(status_code=400, detail="Token inválido.")
        
        email = payload.get("sub")
        usuario = db.query(UsuarioDB).filter(UsuarioDB.email == email).first()
        if not usuario:
            raise HTTPException(status_code=404, detail="Utilizador não encontrado.")
            
        usuario.is_verificado = True
        db.commit()
        return Response(content="<h1>E-mail verificado com sucesso!</h1><p>Pode voltar à página e fazer login.</p>", media_type="text/html")
        
    except jwt.PyJWTError:
        raise HTTPException(status_code=400, detail="O link expirou ou é inválido.")

@app.get("/api/clima/{planta_id}")
def obter_clima_atual_planta(
    planta_id: int,
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    planta = db.query(PlantaDB).filter(
        PlantaDB.id == planta_id,
        PlantaDB.usuario_id == usuario_logado.id,
    ).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    if planta.latitude is not None and planta.longitude is not None:
        temp = _obter_temperatura(float(planta.latitude), float(planta.longitude))
    else:
        temp = _obter_temperatura(-23.66, -46.46)

    return {"temperatura": temp}

@app.post("/api/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    credencial = form_data.username.lower()
    usuario = db.query(UsuarioDB).filter(
        (UsuarioDB.email == credencial) | (UsuarioDB.username == credencial)
    ).first()
    
    if not usuario or not verificar_senha(form_data.password, usuario.senha_hash):
        raise HTTPException(status_code=401, detail="Credenciais incorretas")
        
    if not usuario.is_verificado:
        raise HTTPException(status_code=403, detail="Por favor, verifique o seu e-mail antes de entrar.")
    
    expiracao = datetime.utcnow() + timedelta(minutes=TEMPO_EXPIRACAO_MINUTOS)
    token = jwt.encode({"sub": usuario.email, "exp": expiracao}, SECRET_KEY, algorithm=ALGORITHM)
    return {"access_token": token, "token_type": "bearer"}


@app.post("/api/esqueci-senha")
def esqueci_senha(dados: RecuperarSenhaIn, db: Session = Depends(get_db)):
    usuario = db.query(UsuarioDB).filter(UsuarioDB.email == dados.email.lower()).first()
    if not usuario:
        return {"status": "sucesso", "mensagem": "Se o e-mail existir, receberá um link de recuperação."}
        
    token_recuperacao = jwt.encode(
        {"sub": usuario.email, "tipo": "recuperacao", "exp": datetime.utcnow() + timedelta(minutes=15)},
        SECRET_KEY, algorithm=ALGORITHM
    )
    
    link = f"{URL_FRONTEND}/login?reset_token={token_recuperacao}"
    corpo_email = f"""
    <h2>Recuperação de Senha</h2>
    <p>Recebemos um pedido para alterar a senha da sua conta.</p>
    <a href="{link}" style="display:inline-block; padding:10px 20px; background:#BE6A42; color:white; text-decoration:none; border-radius:8px;">Redefinir Senha</a>
    <p>Se não pediu isto, ignore este e-mail. Este link expira em 15 minutos.</p>
    """
    enviar_email(usuario.email, "Redefinição de Senha - SintesIA", corpo_email)
    
    return {"status": "sucesso", "mensagem": "E-mail de recuperação enviado."}


@app.post("/api/redefinir-senha")
def redefinir_senha(dados: RedefinirSenhaIn, db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(dados.token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("tipo") != "recuperacao":
            raise HTTPException(status_code=400, detail="Token inválido para recuperação.")
            
        usuario = db.query(UsuarioDB).filter(UsuarioDB.email == payload.get("sub")).first()
        if not usuario:
            raise HTTPException(status_code=404, detail="Utilizador não encontrado.")
            
        usuario.senha_hash = gerar_hash_senha(dados.nova_senha)
        db.commit()
        return {"status": "sucesso", "mensagem": "Senha alterada com sucesso!"}
        
    except jwt.PyJWTError:
        raise HTTPException(status_code=400, detail="O link expirou. Peça uma nova recuperação.")


# ===========================================================================
# 8. GESTÃO DE PERFIL
# ===========================================================================
@app.get("/api/perfil")
def obter_perfil(usuario_logado: UsuarioDB = Depends(obter_usuario_atual)):
    return {
        "username": usuario_logado.username,
        "email": usuario_logado.email,
        "is_verificado": usuario_logado.is_verificado,
    }


@app.put("/api/perfil")
def atualizar_perfil(
    dados: PerfilUpdate, 
    db: Session = Depends(get_db), 
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    if dados.username.lower() != usuario_logado.username:
        if db.query(UsuarioDB).filter(UsuarioDB.username == dados.username.lower()).first():
            raise HTTPException(status_code=400, detail="Username já em uso.")
            
    if dados.email.lower() != usuario_logado.email:
        if db.query(UsuarioDB).filter(UsuarioDB.email == dados.email.lower()).first():
            raise HTTPException(status_code=400, detail="E-mail já em uso.")

    usuario_logado.username = dados.username.lower()
    usuario_logado.email = dados.email.lower()
    db.commit()
    return {"status": "sucesso", "mensagem": "Perfil atualizado!"}


@app.put("/api/perfil/senha")
def atualizar_senha(
    dados: SenhaUpdate, 
    db: Session = Depends(get_db), 
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    if not verificar_senha(dados.senha_atual, usuario_logado.senha_hash):
        raise HTTPException(status_code=401, detail="A senha atual está incorreta.")
        
    senha_valida, msg_erro = validar_forca_senha(dados.nova_senha)
    if not senha_valida:
        raise HTTPException(status_code=400, detail=msg_erro)
        
    usuario_logado.senha_hash = gerar_hash_senha(dados.nova_senha)
    db.commit()
    return {"status": "sucesso", "mensagem": "Senha alterada com segurança."}


# ===========================================================================
# 9. CRUD DE PLANTAS E DASHBOARD
# ===========================================================================
@app.post("/api/plantas")
def cadastrar_planta(
    planta: PlantaCreate, 
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    dados_planta = planta.model_dump()
    dados_planta["usuario_id"] = usuario_logado.id
    
    nova_planta = PlantaDB(**dados_planta)
    db.add(nova_planta)
    db.commit()
    db.refresh(nova_planta)
    return {
        "status": "sucesso", 
        "planta_id": nova_planta.id,
        "mensagem": "Planta cadastrada!"
    }


@app.put("/api/plantas/{planta_id}")
def editar_planta(
    planta_id: int,
    dados: PlantaUpdate,
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    planta = db.query(PlantaDB).filter(PlantaDB.id == planta_id, PlantaDB.usuario_id == usuario_logado.id).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    planta.nome_apelido = dados.nome_apelido
    planta.especie_identificada = dados.especie_identificada
    planta.localizacao = dados.localizacao
    planta.possui_sensor = dados.possui_sensor
    planta.mac_sensor = dados.mac_sensor if dados.possui_sensor else None

    db.commit()
    db.refresh(planta)
    return {"status": "sucesso", "mensagem": "Planta atualizada!"}


@app.get("/api/plantas")
def listar_plantas(
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    plantas = db.query(PlantaDB).filter(PlantaDB.usuario_id == usuario_logado.id).all()
    return [
        {
            "id": p.id,
            "nome": p.nome_apelido,
            "sensor": bool(p.possui_sensor),
            "localizacao": p.localizacao,
            "especie": p.especie_identificada,
        }
        for p in plantas
    ]


@app.get("/api/dashboard")
def obter_dashboard(
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    plantas = db.query(PlantaDB).filter(PlantaDB.usuario_id == usuario_logado.id).all()
    if not plantas:
        return []

    planta_ids = [p.id for p in plantas]

    # Busca em lote a última leitura de solo para cada planta
    ultimas_leituras = (
        db.query(LeituraSoloDB)
        .filter(LeituraSoloDB.planta_id.in_(planta_ids))
        .distinct(LeituraSoloDB.planta_id)
        .order_by(LeituraSoloDB.planta_id, LeituraSoloDB.id.desc())
        .all()
    )
    mapa_umidade = {l.planta_id: l.umidade_bruta for l in ultimas_leituras}

    # Busca em lote o último diagnóstico (apenas IDs e metadados, sem carregar foto_bytes na RAM)
    ultimos_diags = (
        db.query(
            DiagnosticoDB.id,
            DiagnosticoDB.planta_id,
            DiagnosticoDB.foto_url,
            case((DiagnosticoDB.foto_bytes.isnot(None), True), else_=False).label("tem_bytes")
        )
        .filter(DiagnosticoDB.planta_id.in_(planta_ids))
        .distinct(DiagnosticoDB.planta_id)
        .order_by(DiagnosticoDB.planta_id, DiagnosticoDB.id.desc())
        .all()
    )
    mapa_fotos = {
        d.planta_id: f"/api/foto/{d.id}" if d.tem_bytes else d.foto_url
        for d in ultimos_diags
    }

    # Busca mapa de toxicidade na base botânica (em lote, sem pesar o banco)
    mapa_toxicidade = []
    try:
        mapa_toxicidade = db.execute(
            text("SELECT LOWER(especie), toxica_pets FROM base_conhecimento_botanico")
        ).fetchall()
    except Exception:
        pass

    def verificar_pet_planta(especie_str: str | None) -> bool | None:
        if not especie_str or not mapa_toxicidade:
            return None
        esp_lower = especie_str.lower()
        for esp_db, tox in mapa_toxicidade:
            if esp_db in esp_lower or esp_lower in esp_db:
                return tox
        return None

    return [
        {
            "id": p.id,
            "nome": p.nome_apelido,
            "especie": p.especie_identificada,
            "localizacao": p.localizacao,
            "sensor": bool(p.possui_sensor),
            "umidade_atual": mapa_umidade.get(p.id) if p.possui_sensor else None,
            "foto_url": mapa_fotos.get(p.id),
            "mac_sensor": p.mac_sensor,
            "toxica_pets": verificar_pet_planta(p.especie_identificada),
        }
        for p in plantas
    ]


@app.delete("/api/plantas/{planta_id}")
def excluir_planta(
    planta_id: int,
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual)
):
    planta = db.query(PlantaDB).filter(PlantaDB.id == planta_id, PlantaDB.usuario_id == usuario_logado.id).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    db.query(DiagnosticoDB).filter(DiagnosticoDB.planta_id == planta_id).delete()
    db.query(LeituraSoloDB).filter(LeituraSoloDB.planta_id == planta_id).delete()
    db.query(MensagemChatDB).filter(MensagemChatDB.planta_id == planta_id).delete()

    db.delete(planta)
    db.commit()
    return {"status": "sucesso", "mensagem": "Planta excluída com sucesso!"}


# ===========================================================================
# 10. TELEMETRIA IOT E DIAGNÓSTICOS (IA / FOTOS)
# ===========================================================================
@app.post("/api/telemetria")
def receber_telemetria(
    dados: LeituraIoT, 
    db: Session = Depends(get_db),
    x_api_key: str | None = Header(None, alias="X-API-Key"),
):
    if IOT_API_KEY and x_api_key != IOT_API_KEY:
        raise HTTPException(status_code=401, detail="Chave de telemetria não autorizada.")

    if dados.umidade < 0 or dados.umidade > 100:
        raise HTTPException(status_code=400, detail="Valor de umidade inválido (deve estar entre 0 e 100).")

    planta = db.query(PlantaDB).filter(PlantaDB.mac_sensor == dados.mac_sensor).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Hardware não autorizado (MAC não encontrado).")

    nova_leitura = LeituraSoloDB(planta_id=planta.id, umidade_bruta=dados.umidade)
    db.add(nova_leitura)
    db.commit()
    return {"status": "sucesso", "mensagem": f"Dados do solo salvos para a Planta {planta.id}!"}


@app.post("/api/identificar_planta")
def identificar_planta(
    foto: UploadFile = File(...),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    try:
        conteudo = foto.file.read()
        if not conteudo:
            raise HTTPException(status_code=400, detail="Imagem não enviada ou vazia.")

        prompt = (
            "Identifique a espécie desta planta. Responda APENAS com o nome popular "
            "mais comum seguido do nome científico entre parênteses. "
            "Exemplo: Espada de São Jorge (Sansevieria trifasciata). "
            "Se não houver planta na imagem, responda: Nenhuma planta detectada."
        )

        nome_sugerido = executar_ia(
            prompt=prompt,
            foto_bytes=conteudo,
            mime_type=foto.content_type or "image/jpeg",
        )

        if "Nenhuma planta" in nome_sugerido:
            return {"status": "erro", "mensagem": "Nenhuma planta detectada na imagem."}

        return {"status": "sucesso", "nome_sugerido": nome_sugerido}

    except HTTPException:
        raise
    except Exception as e:
        print(f"[identificar_planta] erro: {traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=f"Erro interno: {str(e)}")


@app.post("/api/diagnostico")
def gerar_diagnostico(
    planta_id: int = Form(...),
    foto: UploadFile = File(...),
    lat: float = Form(None),
    lon: float = Form(None),
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    planta = db.query(PlantaDB).filter(
        PlantaDB.id == planta_id,
        PlantaDB.usuario_id == usuario_logado.id,
    ).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    conteudo_foto = foto.file.read()
    if not conteudo_foto:
        raise HTTPException(status_code=400, detail="A foto recebida está vazia - provável falha na captura da câmera.")

    # Prioriza a localização salva no cadastro da planta
    if planta.latitude is not None and planta.longitude is not None:
        temp_atual = _obter_temperatura(float(planta.latitude), float(planta.longitude))
    elif lat is not None and lon is not None:
        temp_atual = _obter_temperatura(lat, lon)
    else:
        temp_atual = _obter_temperatura(-23.66, -46.46)

    ultimo_diagnostico = (
        db.query(DiagnosticoDB)
        .filter(DiagnosticoDB.planta_id == planta_id)
        .order_by(DiagnosticoDB.id.desc())
        .first()
    )
    if ultimo_diagnostico:
        texto_historico = (
            "HISTÓRICO DA PLANTA: Na última análise, o parecer foi:\n"
            f'"{ultimo_diagnostico.parecer_ia}"\n\n'
            "Sua tarefa é COMPARAR a foto atual com esse histórico para preencher o campo de Evolução."
        )
    else:
        texto_historico = "Este é o primeiro registro desta planta. Não há histórico anterior."

    umidade_solo = "Sem hardware"
    if planta.possui_sensor:
        ultima_leitura = (
            db.query(LeituraSoloDB)
            .filter(LeituraSoloDB.planta_id == planta_id)
            .order_by(LeituraSoloDB.id.desc())
            .first()
        )
        umidade_solo = ultima_leitura.umidade_bruta if ultima_leitura else "Desconhecida"

    especie_cadastrada = planta.especie_identificada or "Desconhecida"
    rag = consultar_rag_neon(db, especie_cadastrada, "cuidados rega luz temperatura pragas doencas")
    prompt_ia = _montar_prompt_diagnostico(
        especie_cadastrada, umidade_solo, temp_atual, texto_historico, rag["contexto"]
    )

    parecer = executar_ia(
        prompt=prompt_ia,
        foto_bytes=conteudo_foto,
        mime_type=foto.content_type or "image/jpeg",
    )

    novo_diagnostico = DiagnosticoDB(
        planta_id=planta_id,
        foto_bytes=conteudo_foto,
        clima_temp=temp_atual,
        parecer_ia=parecer,
        status_evolucao="Análise Realizada",
    )
    db.add(novo_diagnostico)
    db.commit()
    db.refresh(novo_diagnostico)

    return {
        "status": "sucesso",
        "planta_tem_sensor": bool(planta.possui_sensor),
        "temperatura_local": temp_atual,
        "umidade_solo": umidade_solo,
        "diagnostico_ia": parecer,
        "foto_url": f"/api/foto/{novo_diagnostico.id}",
    }


@app.get("/api/foto/{diagnostico_id}")
def obter_foto(diagnostico_id: int, db: Session = Depends(get_db)):
    diagnostico = db.query(DiagnosticoDB).filter(DiagnosticoDB.id == diagnostico_id).first()
    if not diagnostico or not diagnostico.foto_bytes:
        raise HTTPException(status_code=404, detail="Foto não encontrada.")

    headers = {"Cache-Control": "public, max-age=604800, immutable"}
    return Response(content=diagnostico.foto_bytes, media_type="image/jpeg", headers=headers)


@app.get("/api/diagnosticos/{planta_id}")
def listar_diagnosticos(
    planta_id: int, 
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    planta = db.query(PlantaDB).filter(
        PlantaDB.id == planta_id, 
        PlantaDB.usuario_id == usuario_logado.id
    ).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    diagnosticos = (
        db.query(DiagnosticoDB)
        .filter(DiagnosticoDB.planta_id == planta_id)
        .order_by(DiagnosticoDB.id.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "foto_url": f"/api/foto/{d.id}" if d.foto_bytes else d.foto_url,
            "clima_temp": float(d.clima_temp) if d.clima_temp else None,
            "parecer_ia": d.parecer_ia,
            "criado_em": (d.criado_em - timedelta(hours=3)).strftime("%d/%m/%Y %H:%M") if d.criado_em else "Data desconhecida",
        }
        for d in diagnosticos
    ]


# ===========================================================================
# 11. CHAT BOTÂNICO
# ===========================================================================
@app.get("/api/chat/{planta_id}")
def listar_mensagens_chat(
    planta_id: int, 
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    planta = db.query(PlantaDB).filter(
        PlantaDB.id == planta_id, 
        PlantaDB.usuario_id == usuario_logado.id
    ).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    mensagens = db.query(MensagemChatDB).filter(MensagemChatDB.planta_id == planta_id).order_by(MensagemChatDB.id.asc()).all()
    return [{"papel": m.papel, "texto": m.texto} for m in mensagens]


@app.post("/api/chat/{planta_id}")
def enviar_mensagem_chat(
    planta_id: int, 
    msg: MensagemChatIn, 
    db: Session = Depends(get_db),
    usuario_logado: UsuarioDB = Depends(obter_usuario_atual),
):
    planta = db.query(PlantaDB).filter(
        PlantaDB.id == planta_id, 
        PlantaDB.usuario_id == usuario_logado.id
    ).first()
    if not planta:
        raise HTTPException(status_code=404, detail="Planta não encontrada.")

    agora_utc = datetime.utcnow()
    agora_br_str = (agora_utc - timedelta(hours=3)).strftime("%d/%m/%Y às %H:%M")
    especie = planta.especie_identificada or "desconhecida"

    # Busca a temperatura atual na localização fixa da planta
    if planta.latitude is not None and planta.longitude is not None:
        temp_atual = _obter_temperatura(float(planta.latitude), float(planta.longitude))
    else:
        temp_atual = _obter_temperatura(-23.66, -46.46)

    ultima_leitura = (
        db.query(LeituraSoloDB)
        .filter(LeituraSoloDB.planta_id == planta_id)
        .order_by(LeituraSoloDB.id.desc())
        .first()
    )
    if ultima_leitura and ultima_leitura.umidade_bruta is not None:
        dt_leitura = (
            (ultima_leitura.criado_em - timedelta(hours=3)).strftime("%d/%m/%Y às %H:%M")
            if ultima_leitura.criado_em
            else "sem data"
        )
        umidade = f"{ultima_leitura.umidade_bruta}% (medido em {dt_leitura}; 0% = seco, 100% = encharcado)"
    else:
        umidade = "Sem sensor conectado (oriente o usuário a tocar a terra com o dedo para conferir antes de regar)"

    ultimo_diag = (
        db.query(DiagnosticoDB)
        .filter(DiagnosticoDB.planta_id == planta_id)
        .order_by(DiagnosticoDB.id.desc())
        .first()
    )
    if ultimo_diag:
        dt_diag = (
            (ultimo_diag.criado_em - timedelta(hours=3)).strftime("%d/%m/%Y às %H:%M")
            if ultimo_diag.criado_em
            else "sem data"
        )
        diag_texto = f"(Registrado em {dt_diag}): {ultimo_diag.parecer_ia}"
    else:
        diag_texto = "Nenhum laudo gerado ainda."

    rag = consultar_rag_neon(db, especie, msg.texto)

    historico_db = (
        db.query(MensagemChatDB)
        .filter(MensagemChatDB.planta_id == planta_id)
        .order_by(MensagemChatDB.id.asc())
        .all()
    )

    info_tempo_chat = "Esta é a primeira mensagem desta conversa."
    if historico_db and historico_db[-1].criado_em:
        horas = (agora_utc - historico_db[-1].criado_em).total_seconds() / 3600
        ultima_data_br = (historico_db[-1].criado_em - timedelta(hours=3)).strftime("%d/%m/%Y às %H:%M")

        if horas >= 6:
            info_tempo_chat = (
                f"ATENÇÃO TEMPORAL: A última mensagem deste chat foi em {ultima_data_br} "
                f"(há cerca de {int(horas)} horas). NÃO assuma que a terra continua úmida ou seca "
                "com base no que o usuário disse naquela conversa antiga."
            )
        else:
            info_tempo_chat = f"A última mensagem deste chat foi recente ({ultima_data_br}, há menos de 6 horas)."

    contexto_sistema = f"""Você é o assistente virtual botânico do SintesIA, focado EXCLUSIVAMENTE nesta planta.
Data e hora atual: {agora_br_str}
Nome/Apelido da planta: {planta.nome_apelido}
Espécie Científica: {especie}
Local onde fica: {planta.localizacao or "Não informado"}
Temperatura ambiente atual no local da planta: {temp_atual}°C

Umidade atual do solo via sensor IoT: {umidade}
Último parecer técnico registrado {diag_texto}
- Ficha botânica da espécie:
{rag["contexto"]}
- Contexto temporal do chat: {info_tempo_chat}

Regras:
1. TEMPORALIDADE: Nunca trate mensagens de horas ou dias atrás como se tivessem acabado de acontecer. Se a última mensagem não for recente e a planta não tiver leitura atual de sensor, peça para o usuário tocar a terra agora para conferir antes de regar. Nunca cite a temperatura do último laudo como se fosse a temperatura de hoje; use apenas a 'Temperatura ambiente atual no local da planta' ({temp_atual}°C).
2. Ao sugerir regas, baseie-se SEMPRE na 'Umidade atual do solo via sensor IoT' acima. Ignore qualquer menção de 'leitura desconhecida' ou 'sem hardware' que exista no laudo antigo.
3. SEGURANÇA PARA PETS: Quando o usuário perguntar sobre cuidados gerais, local ideal, sol/sombra ou onde colocar a planta, inclua uma frase curta avisando se a espécie é tóxica ou segura para cães e gatos.
4. Responda apenas sobre jardinagem e sobre os dados desta planta, em parágrafos curtos, linguagem simples (sem jargões técnicos) e sem saudações repetitivas como 'Olá!' se o chat já tiver histórico."""

    historico_formatado = []
    for m in historico_db[-6:]:
        dt_str = (m.criado_em - timedelta(hours=3)).strftime("%d/%m %H:%M") if m.criado_em else ""
        prefixo = f"[{dt_str}] " if dt_str else ""
        historico_formatado.append(
            type("MsgTemp", (), {"papel": m.papel, "texto": f"{prefixo}{m.texto}"})()
        )

    nova_msg_user = MensagemChatDB(planta_id=planta_id, papel="user", texto=msg.texto)
    db.add(nova_msg_user)
    db.commit()

    texto_resposta = executar_ia(
        prompt=msg.texto,
        system_instruction=contexto_sistema,
        historico_mensagens=historico_formatado,
    )

    nova_msg_model = MensagemChatDB(planta_id=planta_id, papel="model", texto=texto_resposta)
    db.add(nova_msg_model)
    db.commit()

    return {"status": "sucesso", "resposta": texto_resposta}