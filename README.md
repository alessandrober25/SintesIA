## Sobre o Projeto

O **SintesIA** foi desenvolvido para ajudar pessoas sem experiência em jardinagem a acompanhar a saúde de suas plantas no dia a dia. O sistema cruza dados reais de umidade do solo capturados por sensores IoT, condições climáticas locais e análise visual por Inteligência Artificial para entregar recomendações práticas de rega e manejo.

### Funcionalidades Principais

* **Identificação de Espécies:** reconhecimento automático do nome popular e científico a partir de uma foto tirada pela câmera ou enviada da galeria.

* **Diagnóstico Visual e Cálculo de Rega:** avaliação do estado das folhas e do solo combinando imagem, umidade medida pelo sensor, temperatura local em tempo real e base botânica verificada (RAG).

* **Assistente Virtual Contextualizado:** chat individual por planta que considera o histórico de laudos, a leitura atual do sensor e o intervalo de tempo desde a última interação.

* **Alerta de Toxicidade para Pets:** verificação automática na base botânica indicando se a espécie é segura ou tóxica para cães e gatos.

* **Linha do Tempo e Evolução:** armazenamento de registros fotográficos e comparação visual entre avaliações anteriores e atuais.

* **Autenticação e Segurança:** cadastro com verificação de conta por e-mail, recuperação de senha via token JWT e proteção das rotas de telemetria por chave de API.

([voltar ao topo](#readme-top))

### Tecnologias Utilizadas

* **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, PyJWT e Bcrypt

* **Banco de Dados e Busca Vetorial:** PostgreSQL (Neon) com extensão `pgvector`

* **Inteligência Artificial:** Google GenAI SDK (`gemini-3.5-flash-lite` e `gemini-embedding-001`) com fallback automático para Groq (`qwen/qwen3.8-27b`)

* **Frontend:** HTML5, Tailwind CSS e JavaScript (Vanilla JS)

* **Hardware e Dados Externos:** ESP32-C3 (C++/Arduino) e API Open-Meteo

* **Hospedagem e Deploy:** Render (Web Service)

([voltar ao topo](#readme-top))

## Como Começar

Siga os passos abaixo para executar o projeto localmente ou realizar a publicação na nuvem.

### Pré-requisitos

* Python 3.10 ou superior

* Instância PostgreSQL com a extensão `pgvector` habilitada

* Chave de API do Google Gemini (e opcionalmente da Groq para fallback)

* Conta SMTP configurada para envio de e-mails de ativação e recuperação de senha

### Instalação Local

1. Clone o repositório:

   ```
   git clone https://github.com/alessandrober25/SintesIA.git
   cd SintesIA
   
   ```

2. Crie e ative um ambiente virtual:

   ```
   python -m venv venv
   source venv/bin/activate
   
   ```

   *(No Windows, utilize `venv\Scripts\activate`)*

3. Instale as dependências:

   ```
   pip install -r requirements.txt
   
   ```

4. Inicie o servidor de desenvolvimento:

   ```
   uvicorn main:app --reload
   
   ```

Acesse `http://localhost:8000` no navegador.

### Configuração de Ambiente

Crie um arquivo `.env` na raiz do projeto (ou configure diretamente no painel do Render) com as seguintes variáveis:

```
DATABASE_URL=postgresql://usuario:senha@host/banco?sslmode=require
GEMINI_API_KEY=sua_chave_gemini
GROQ_API_KEY=sua_chave_groq
JWT_SECRET=sua_chave_secreta_jwt
IOT_API_KEY=sua_chave_para_o_esp32

SMTP_SERVER=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=seu_email@gmail.com
SMTP_PASSWORD=sua_senha_de_app
URL_FRONTEND=https://seu-servico.onrender.com

```

### Deploy no Render

1. Crie um novo **Web Service** no painel do Render conectado ao repositório `alessandrober25/SintesIA`.

2. Configure os comandos de build e inicialização:

   * **Build Command:** `pip install -r requirements.txt`

   * **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`

3. Adicione todas as variáveis listadas na seção anterior na aba **Environment** do serviço, garantindo que `URL_FRONTEND` aponte para o endereço público gerado pelo Render (`https://...onrender.com`) para que os links de verificação de e-mail funcionem corretamente.

4. No firmware do ESP32-C3, atualize o endpoint de destino para `https://seu-servico.onrender.com/api/telemetria` com o cabeçalho `X-API-Key`.

([voltar ao topo](#readme-top))

## Estrutura do Projeto

```
SintesIA/
├── main.py                      # Aplicação FastAPI, modelos SQLAlchemy, RAG e rotas da API
├── popular_rag_neon.py          # Script para popular a base botânica vetorial no PostgreSQL
├── corrigir_toxicidade_pets.py  # Script para atualizar informações de toxicidade para pets
├── requirements.txt             # Dependências Python do backend
├── .env                         # Variáveis de ambiente locais (não versionado)
├── .gitignore                   # Arquivos e pastas ignorados pelo Git
└── static/
    ├── index.html               # Interface principal (Dashboard, Cadastro, Prontuário e Perfil)
    ├── login.html               # Tela de login, registro e recuperação de senha
    ├── app.js                   # Lógica de frontend, câmera, GPS, clima e chat
    └── style.css                # Estilos customizados e animações

```

([voltar ao topo](#readme-top))

## Principais Endpoints

| Método | Rota | Descrição | Autenticação | 
| ----- | ----- | ----- | ----- | 
| `POST` | `/api/registrar` | Cria uma nova conta e envia e-mail de verificação | Pública | 
| `POST` | `/api/login` | Autentica o usuário e retorna o token Bearer JWT | Pública | 
| `GET` | `/api/dashboard` | Lista as plantas do usuário com última leitura e foto | JWT | 
| `POST` | `/api/plantas` | Cadastra uma nova planta com coordenadas fixas | JWT | 
| `POST` | `/api/identificar_planta` | Identifica a espécie a partir de uma imagem | JWT | 
| `POST` | `/api/diagnostico` | Gera análise visual, cálculo de rega e salva histórico | JWT | 
| `GET` | `/api/clima/{planta_id}` | Consulta a temperatura atual no local da planta | JWT | 
| `POST` | `/api/chat/{planta_id}` | Envia mensagem ao assistente botânico da planta | JWT | 
| `POST` | `/api/telemetria` | Recebe leituras de umidade enviadas pelo ESP32-C3 | `X-API-Key` | 

([voltar ao topo](#readme-top))

## Roadmap

* \[x\] Cadastro de plantas com captura automática de geolocalização

* \[x\] Pipeline multimodal com Gemini e fallback automático via Groq

* \[x\] Busca vetorial (RAG) no PostgreSQL com alertas de toxicidade para pets

* \[x\] Atualização periódica do clima local na ficha da planta

* \[x\] Deploy em nuvem via Render conectado ao banco Neon

* \[ \] Autodescoberta de sensores ESP32-C3 na tela de cadastro

* \[ \] Notificações push ou alertas por e-mail quando a umidade atingir nível crítico

([voltar ao topo](#readme-top))

## Licença

Distribuído sob a licença MIT. Consulte o arquivo `LICENSE` para mais informações.

([voltar ao topo](#readme-top))

## Contato

Alessandro Rodrigues dos Santos — @alessandrober25

Ana Júlia P. Juncioni

Matheus Alves da Silva

Link do Projeto: <https://github.com/alessandrober25/SintesIA>

([voltar ao topo](#readme-top))
