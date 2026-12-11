// ==========================================
// Ícones reutilizados na renderização dinâmica
// ==========================================
const ICONE_FOLHA = `<svg class="icon" style="width:1.6em;height:1.6em;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21c0-8 4-14 14-16-1 9-6 14-14 16Z"/><path d="M5 21c2-4 5-7 9-9"/></svg>`;
const ICONE_FOLHA_GRANDE = `<svg class="icon" style="width:2.2em;height:2.2em;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21c0-8 4-14 14-16-1 9-6 14-14 16Z"/><path d="M5 21c2-4 5-7 9-9"/></svg>`;
const ICONE_GOTA = `<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/></svg>`;
const ICONE_SINAL = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8.5a10 10 0 0 1 14 0"/><path d="M7.8 11.8a6 6 0 0 1 8.4 0"/><path d="M10.6 15a2 2 0 0 1 2.8 0"/></svg>`;
const ICONE_TOMADA = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0V8Z"/><path d="M12 17v4"/></svg>`;
const ICONE_SPARK = `<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z"/></svg>`;
const ICONE_ALERTA = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 16.5h.01"/><circle cx="12" cy="12" r="9"/></svg>`;
const ICONE_CHEVRON = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
const ICONE_PET = `<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/></svg>`;

// Escapa texto vindo do servidor antes de entrar em innerHTML
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Banner "Resumo de hoje", contador e status da sidebar
function atualizarResumo(plantas) {
    const secas = plantas.filter(p => p.sensor && p.umidade_atual !== null && p.umidade_atual < 30);
    const ativos = plantas.filter(p => p.sensor && p.umidade_atual !== null).length;
    const comSensor = plantas.filter(p => p.sensor).length;
    const banner = document.getElementById('banner-resumo');
    const acao = document.getElementById('banner-acao');
    let titulo, texto;
    if (!plantas.length) {
        titulo = 'Seu jardim está esperando'; texto = 'Cadastre a primeira planta para começar o diário.';
    } else if (secas.length) {
        titulo = secas.length === 1 ? `${secas[0].nome} precisa de água` : `${secas.length} plantas precisam de água`;
        texto = 'Umidade do solo abaixo de 30%.';
    } else {
        titulo = 'Seu jardim está em dia';
        texto = ativos ? 'Nenhuma planta com solo seco agora.' : 'Conecte um sensor para acompanhar a umidade em tempo real.';
    }
    banner.classList.toggle('alerta', secas.length > 0);
    document.getElementById('banner-titulo').innerText = titulo;
    document.getElementById('banner-texto').innerText = texto;
    acao.classList.toggle('hidden', !secas.length);
    acao.onclick = secas.length ? () => abrirProntuario(secas[0].id) : null;
    document.getElementById('contador-plantas').innerText = plantas.length ? `${plantas.length} ${plantas.length === 1 ? 'planta' : 'plantas'}` : '';
    document.getElementById('side-titulo').innerText = comSensor ? 'Sensores conectados' : 'Servidor conectado';
    document.getElementById('side-sub').innerText = comSensor ? `${ativos} de ${comSensor} enviando dados` : 'Nenhum sensor cadastrado';
}

// Saudação e iniciais do avatar
(async function saudacao() {
    const h = new Date().getHours();
    const periodo = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const el = document.getElementById('saudacao');
    el.innerText = periodo;
    try {
        const r = await apiFetch('/api/perfil');
        if (!r.ok) return;
        const d = await r.json();
        el.innerText = `${periodo}, ${d.username}`;
        const ini = (d.username || '?').slice(0, 2).toUpperCase();
        document.getElementById('avatar-topo').innerText = ini;
        document.getElementById('perfil-avatar').innerText = ini;
        document.getElementById('perfil-nome-card').innerText = d.username;
        document.getElementById('perfil-email-card').innerText = d.email;
    } catch (e) {}
})();

const toggleSidebar = alternarSidebar;
// Variáveis globais de controle
let streamDeVideo = null;
let modoCameraAtual = '';
let fotoTriagemBlob = null;
let plantasGlobais = [];
let plantaSelecionadaId = null; 
let listaHistorico = [];
let indiceHist = 0;
let loopTempoReal = null;
let loopClimaAtual = null;
let ultimoDashboardJson = ''; 

const token = localStorage.getItem('sintesia_token');
if (!token) {
    window.location.href = '/login';
}

// ==========================================
// Interceptador Central de Requisições (Segurança)
// ==========================================
async function apiFetch(url, options = {}) {
    const tokenAtual = localStorage.getItem('sintesia_token');

    options.headers = options.headers || {};

    if (tokenAtual) {
        options.headers['Authorization'] = `Bearer ${tokenAtual}`;
    }

    const response = await fetch(url, options);

    if (response.status === 401) {
        localStorage.removeItem('sintesia_token');
        window.location.href = '/login';
        throw new Error("Sessão expirada. Faça login novamente.");
    }

    return response;
}

// ==========================================
// Navegação entre telas
// ==========================================
function abrirTela(nomeTela) {
    localStorage.setItem('telaAtual', nomeTela);
    fecharCamera();

    document.querySelectorAll('.tela').forEach(t => t.classList.remove('ativa'));
    document.getElementById(`tela-${nomeTela}`).classList.add('ativa');

    document.getElementById('btn-voltar').classList.toggle('hidden', nomeTela === 'dashboard');
    atualizarMigalhas(nomeTela);

    const alvo = nomeTela === 'prontuario' ? 'dashboard' : nomeTela;
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === alvo));
    window.scrollTo({ top: 0 });

    if (loopTempoReal) {
        clearInterval(loopTempoReal);
        if (loopClimaAtual) {
        clearInterval(loopClimaAtual);
        loopClimaAtual = null;
    }
        loopTempoReal = null;
    }

    if (nomeTela === 'dashboard') {
        carregarDashboard();
        loopTempoReal = setInterval(carregarDashboard, 5000);
    } else if (nomeTela === 'prontuario') {
        loopTempoReal = setInterval(atualizarFichaTempoReal, 5000);
    } else if (nomeTela === 'perfil') {
        carregarPerfil();
    }
}

// ==========================================
// Lógica de Perfil
// ==========================================
async function carregarPerfil() {
    try {
        const res = await apiFetch('/api/perfil');
        if (res.ok) {
            const dados = await res.json();
            document.getElementById('perfil-username').value = dados.username;
            document.getElementById('perfil-email').value = dados.email;
            document.getElementById('perfil-nome-card').innerText = dados.username;
            document.getElementById('perfil-email-card').innerText = dados.email;
        }
    } catch (e) {
        console.error("Erro ao carregar perfil");
    }
}

async function salvarPerfil() {
    const btn = document.getElementById('btn-salvar-perfil');
    const username = document.getElementById('perfil-username').value.trim();
    const email = document.getElementById('perfil-email').value.trim();
    
    btn.disabled = true; btn.innerText = "Salvando...";

    try {
        const res = await apiFetch('/api/perfil', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email })
        });
        
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Erro ao salvar.");
        
        alert("Perfil atualizado com sucesso!");
    } catch (err) {
        alert(err.message);
    } finally {
        btn.disabled = false; btn.innerText = "Salvar Alterações";
    }
}

async function atualizarSenha() {
    const btn = document.getElementById('btn-atualizar-senha');
    const senhaAtual = document.getElementById('perfil-senha-atual').value;
    const novaSenha = document.getElementById('perfil-nova-senha').value;
    
    if (!senhaAtual || !novaSenha) return alert("Preencha as duas senhas.");
    
    btn.disabled = true; btn.innerText = "Verificando...";

    try {
        const res = await apiFetch('/api/perfil/senha', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ senha_atual: senhaAtual, nova_senha: novaSenha })
        });
        
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Erro ao alterar senha.");
        
        alert("Senha atualizada com segurança!");
        document.getElementById('perfil-senha-atual').value = '';
        document.getElementById('perfil-nova-senha').value = '';
    } catch (err) {
        alert(err.message);
    } finally {
        btn.disabled = false; btn.innerText = "Alterar Senha";
    }
}

window.onload = () => { 
    const telaSalva = localStorage.getItem('telaAtual') || 'dashboard';
    const idSalvo = localStorage.getItem('plantaAtualId');

    if (telaSalva === 'prontuario' && idSalvo) {
        document.getElementById('tela-dashboard').classList.remove('ativa');
        
        apiFetch('/api/dashboard')
        .then(res => res.json())
        .then(plantas => {
            plantasGlobais = plantas;
            abrirProntuario(parseInt(idSalvo));
        })
        .finally(() => document.dispatchEvent(new Event('app:dados')));
    } else {
        abrirTela(telaSalva);
    }
};

// ==========================================
// Dashboard (tempo real)
// ==========================================
async function carregarDashboard() {
    try {
        const response = await apiFetch('/api/dashboard');
        if (!response.ok) throw new Error("Rota /api/dashboard ausente ou com erro");

        const bruto = await response.text();
        const plantas = JSON.parse(bruto);
        plantasGlobais = plantas;
        restaurarStatusConexao();
        atualizarResumo(plantas);
        const grid = document.getElementById('grid-plantas');
        if (bruto === ultimoDashboardJson && grid.children.length) return;
        ultimoDashboardJson = bruto;
        grid.innerHTML = '';

        if (plantas.length === 0) {
            grid.innerHTML = `<div class="col-span-full bento rounded-[2.2rem] p-8 text-center flex flex-col items-center" style="color: var(--ink-soft);">
                ${ICONE_FOLHA_GRANDE}
                <p class="font-bold text-sm mt-2" style="color: var(--ink);">Seu diário ainda está vazio.</p>
                <p class="text-xs mt-1">Cadastre a primeira planta para acompanhar umidade, fotos e análises.</p>
            </div>`;
            return;
        }

        plantas.forEach(p => {
            const temLeitura = p.sensor && p.umidade_atual !== null;
            const seco = temLeitura && p.umidade_atual < 30;
            let status = ['off', 'Sem sensor'];
            if (p.sensor && !temLeitura) status = ['off', 'Aguardando dados'];
            else if (seco) status = ['aviso', 'Precisa de água'];
            else if (temLeitura) status = ['', 'Solo úmido'];

            let leitura;
            if (temLeitura) {
                leitura = `
                    <div class="fg-leitura ${seco ? 'seco' : ''}"><span>${ICONE_GOTA} Umidade</span><strong>${p.umidade_atual}%</strong></div>
                    <div class="fg-meter"><i class="${seco ? 'baixo' : ''}" style="width: ${Math.max(4, Math.min(100, p.umidade_atual))}%"></i></div>`;
            } else {
                leitura = `<div class="fg-vazio-leitura">${p.sensor ? ICONE_SINAL + ' Aguardando a primeira leitura' : 'Sem sensor IoT conectado'}</div>`;
            }
            const rodape = p.sensor && p.mac_sensor
                ? `<span>${temLeitura ? '<span class="live-dot"></span>' : ''}${esc(p.mac_sensor)}</span>`
                : `<span>Ver ficha</span>`;

            const fotoUrl = p.foto_url || '';
            const card = document.createElement('div');
            card.className = 'fg-card';
            card.setAttribute('role', 'button');
            card.tabIndex = 0;
            card.onclick = () => abrirProntuario(p.id);
            card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirProntuario(p.id); } };
            card.innerHTML = `
                <div class="fg-card-img relative !h-[250px] overflow-hidden flex items-center justify-center" style="background: var(--mineral);">
                    ${ICONE_FOLHA_GRANDE}
                    ${fotoUrl ? `
                        <img src="${esc(fotoUrl)}" alt="" aria-hidden="true" class="absolute inset-0 w-full h-full object-cover scale-125 blur-xl opacity-65 saturate-150 pointer-events-none">
                        <img src="${esc(fotoUrl)}" alt="${esc(p.nome)}" class="relative z-10 w-full h-full object-contain p-1.5" loading="lazy" decoding="async" onerror="this.previousElementSibling?.remove(); this.remove();">
                    ` : ''}
                    <span class="fg-pill ${status[0]} z-20"><i></i>${status[1]}</span>
                    ${p.toxica_pets === true
                        ? `<span class="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shadow-sm" style="background: #FEE2E2; color: #B91C1C;">${ICONE_PET} Tóxica p/ pets</span>`
                        : p.toxica_pets === false
                            ? `<span class="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shadow-sm" style="background: #DCFCE7; color: #166534;">${ICONE_PET} Pet friendly</span>`
                            : ''}
                </div>
                <div class="fg-card-corpo">
                    <span class="fg-card-local">${esc(p.localizacao || 'Sem local')}</span>
                    <h3>${esc(p.nome)}</h3>
                    <p class="esp">${esc(p.especie || 'Espécie não informada')}</p>
                    ${leitura}
                    <div class="fg-card-rodape-wrap"><div class="fg-card-rodape">${rodape}${ICONE_CHEVRON}</div></div>
                </div>`;
            grid.appendChild(card);
        });
    } catch (error) {
        console.error(error);
        const status = document.getElementById('status-conexao');
        status.dataset.estado = 'off';
        status.innerHTML = `<span class="live-dot" style="background: var(--terracotta);"></span> Offline`;
        status.style.background = 'var(--terracotta-soft)';
        status.style.color = 'var(--terracotta-deep)';
    } finally {
        document.dispatchEvent(new Event('app:dados'));
    }
}

function restaurarStatusConexao() {
    const status = document.getElementById('status-conexao');
    if (status.dataset.estado !== 'off') return;
    status.dataset.estado = '';
    status.innerHTML = `<span class="live-dot"></span> Ao vivo`;
    status.style.background = 'var(--chlorophyll-soft)';
    status.style.color = 'var(--chlorophyll-deep)';
}

async function atualizarFichaTempoReal() {
    try {
        const response = await apiFetch('/api/dashboard');
        if (response.ok) {
            plantasGlobais = await response.json();
            
            if (plantaSelecionadaId) {
                const planta = plantasGlobais.find(p => p.id === plantaSelecionadaId);
                
                if (planta && planta.sensor) pintarSensorFicha(planta);
            }
        }
    } catch (error) {
        console.error("Falha ao atualizar a ficha em tempo real:", error);
    }
}

async function abrirProntuario(id) {
    localStorage.setItem('plantaAtualId', id);
    plantaSelecionadaId = id;

    let planta = plantasGlobais.find(p => p.id === id);
    if (!planta) {
        await carregarDashboard();
        planta = plantasGlobais.find(p => p.id === id);
    }

    if (planta) {
        document.getElementById('detalhe-nome').innerText = planta.nome || 'Desconhecido';
        document.getElementById('detalhe-especie').innerText = planta.especie || 'Não informada';
        document.getElementById('detalhe-local').innerText = planta.localizacao || 'Sem local';

        pintarSensorFicha(planta);
        pintarTagPet(planta);
        document.getElementById('pront-especie').innerText = planta.especie || '';
    }

    document.getElementById('titulo-prontuario').innerText = (planta && planta.nome) || 'SintesIA';
    abrirTela('prontuario');
    buscarHistorico();
    carregarChat();
    atualizarClimaAtual();
    loopClimaAtual = setInterval(atualizarClimaAtual, 300000); // 300.000 ms = 5 minutos
}

function buscarHistorico() {
    const card = document.getElementById('card-historico');
    const vazio = document.getElementById('estado-vazio');

    if (!plantaSelecionadaId) return;

    apiFetch(`/api/diagnosticos/${plantaSelecionadaId}`)
    .then(res => res.json())
    .then(historico => {
        if (historico.length === 0) {
            card.classList.add('hidden'); vazio.classList.remove('hidden');
            return;
        }

        vazio.classList.add('hidden'); card.classList.remove('hidden');
        listaHistorico = historico;
        indiceHist = 0; 
        precarregarImagemVizinha();
        renderizarConsultaAtual();
    }).catch(() => alert('Erro ao buscar histórico.'));
}

function precarregarImagemVizinha() {
    const vizinha = listaHistorico[indiceHist + 1];
    if (vizinha) new Image().src = vizinha.foto_url;
}

function navegarHistorico(direcao) {
    indiceHist += direcao;
    renderizarConsultaAtual();
    precarregarImagemVizinha();
}

// Transforma o parecer em campos legíveis com categorias em negrito e dois pontos
function formatarParecer(texto) {
    const linhas = String(texto || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
    const campos = [];
    linhas.forEach(l => {
        const m = l.match(/^\**\s*([A-ZÀ-Ú][^:*\n]{1,70}?)\s*:\s*\**\s*(.*)$/);
        if (m) campos.push({ rotulo: m[1].trim(), valor: m[2].replace(/\*\*/g, '').trim() });
        else if (campos.length) campos[campos.length - 1].valor += ' ' + l.replace(/\*\*/g, '');
        else campos.push({ rotulo: '', valor: l.replace(/\*\*/g, '') });
    });
    if (!campos.some(c => c.rotulo)) {
        return `<p style="font-size:14px;line-height:1.6">${esc(campos.map(c => c.valor).join(' ')).replace(/\n/g, '<br>')}</p>`;
    }
    const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const leituras = campos.filter(c => /^(leitura atual|temperatura)/.test(norm(c.rotulo)));
    const resto = campos.filter(c => !leituras.includes(c));
    let html = '';
    resto.forEach(c => {
        const r = norm(c.rotulo);
        const cls = r.startsWith('acao') ? 'destaque acao' : r.startsWith('diretriz') ? 'destaque' : '';
        html += `<dl class="campo-parecer ${cls}">${c.rotulo ? `<dt><strong>${esc(c.rotulo)}:</strong></dt>` : ''}<dd>${esc(c.valor)}</dd></dl>`;
    });
    if (leituras.length) {
        html += '<div class="leituras">' + leituras.map(c => `<dl class="leitura-box"><dt><strong>${esc(c.rotulo.replace(/ do ambiente/i, ''))}:</strong></dt><dd>${esc(c.valor)}</dd></dl>`).join('') + '</div>';
    }
    return html;
}

function renderizarConsultaAtual() {
    const total = listaHistorico.length;
    const laudo = listaHistorico[indiceHist];
    const imgEl = document.getElementById('hist-img');
    const bgEl = document.getElementById('hist-img-bg');

    imgEl.style.opacity = 0;
    if (bgEl) bgEl.style.opacity = 0;
    imgEl.onload = () => {
        imgEl.style.opacity = 1;
        if (bgEl) bgEl.style.opacity = 0.6;
    };
    imgEl.src = laudo.foto_url;
    if (bgEl) bgEl.src = laudo.foto_url;

    document.getElementById('hist-data').innerText = laudo.criado_em;
    document.getElementById('hist-contador').innerText = `Avaliação ${total - indiceHist} de ${total}`;
    document.getElementById('hist-parecer').innerHTML = formatarParecer(laudo.parecer_ia);

    document.getElementById('btn-antiga').disabled = (indiceHist >= total - 1);
    document.getElementById('btn-nova').disabled = (indiceHist <= 0);
}

function abrirLightbox() {
    const histImg = document.getElementById('hist-img');
    if (!histImg || !histImg.src || histImg.src === window.location.href) return;
    const modal = document.getElementById('modal-lightbox');
    const img = document.getElementById('lightbox-img');
    if (modal && img) {
        img.src = histImg.src;
        modal.classList.remove('hidden');
    }
}

function fecharLightbox() {
    const modal = document.getElementById('modal-lightbox');
    if (modal) modal.classList.add('hidden');
}

// ==========================================
// Câmera e captura de foto
// ==========================================
function toggleMac() { 
    document.getElementById('area-mac').classList.toggle('hidden', !document.getElementById('check-sensor').checked); 
}

async function prepararCamera(modo) {
    modoCameraAtual = modo;

    document.querySelectorAll('.tela').forEach(t => t.classList.remove('ativa'));
    document.getElementById('area-camera').classList.remove('hidden');
    document.getElementById('loading-texto').innerText = modo === 'cadastro' ? 'Identificando espécie...' : 'Gerando análise...';

    try {
        streamDeVideo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        document.getElementById('camera-stream').srcObject = streamDeVideo;
    } catch (erro) {
        alert("Não foi possível acessar a câmera.");
        fecharCamera();
    }
}

function fecharCamera() {
    if (streamDeVideo) streamDeVideo.getTracks().forEach(track => track.stop());
    document.getElementById('preview-foto').classList.add('hidden');
    document.getElementById('camera-stream').classList.remove('hidden');
    document.getElementById('botoes-camera').classList.remove('hidden');
    document.getElementById('loading-ia').classList.add('hidden');
    document.getElementById('area-camera').classList.add('hidden');

    if (modoCameraAtual === 'cadastro') document.getElementById('tela-cadastro').classList.add('ativa');
    if (modoCameraAtual === 'diagnostico') document.getElementById('tela-prontuario').classList.add('ativa');
}

function baterFoto() {
    const video = document.getElementById('camera-stream');
    const canvas = document.getElementById('canvas-foto');
    const preview = document.getElementById('preview-foto');

    const MAX_DIMENSION = 800;
    let width = video.videoWidth;
    let height = video.videoHeight;

    if (width > height) {
        if (width > MAX_DIMENSION) { height *= MAX_DIMENSION / width; width = MAX_DIMENSION; }
    } else {
        if (height > MAX_DIMENSION) { width *= MAX_DIMENSION / height; height = MAX_DIMENSION; }
    }

    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(video, 0, 0, width, height);

    preview.src = canvas.toDataURL('image/jpeg', 0.8);
    preview.classList.remove('hidden');
    video.classList.add('hidden');

    document.getElementById('botoes-camera').classList.add('hidden');
    document.getElementById('loading-ia').classList.remove('hidden');

    canvas.toBlob(blob => {
        const formData = new FormData();
        formData.append('foto', blob, 'foto.jpg');

        if (modoCameraAtual === 'cadastro') {
            fotoTriagemBlob = blob;
            enviarParaIdentificacao(formData);
        } else {
            enviarParaDiagnostico(formData);
        }
    }, 'image/jpeg', 0.7);
}

function enviarParaIdentificacao(formData) {
    const status = document.getElementById('status-cadastro');
    apiFetch('/api/identificar_planta', { method: 'POST', body: formData })
    .then(res => res.json())
    .then(data => {
        fecharCamera();
        if (data.status === "sucesso") {
            document.getElementById('input-especie').value = data.nome_sugerido;
            status.innerHTML = `<span class="px-3 py-1 rounded-full font-bold shadow-sm inline-flex items-center gap-1.5" style="background: var(--chlorophyll-soft); color: var(--chlorophyll-deep);">${ICONE_SPARK} ${data.nome_sugerido.split('(')[0]}</span>`;
        } else {
            status.innerHTML = `<span class="px-3 py-1 rounded-full font-bold inline-flex items-center gap-1.5" style="background: var(--terracotta-soft); color: var(--terracotta-deep);">${ICONE_ALERTA} ${data.mensagem}</span>`;
        }
    }).catch(() => {
        fecharCamera();
        status.innerHTML = `<span style="color: var(--terracotta-deep);">Erro na API</span>`;
    });
}

async function salvarPlanta() {
    const nome = document.getElementById('input-nome').value.trim();
    const local = document.getElementById('input-local').value.trim();
    const especie = document.getElementById('input-especie').value.trim();
    const check = document.getElementById('check-sensor').checked;
    const mac = document.getElementById('input-mac').value.trim();
    const btn = document.getElementById('btn-salvar-cad');

    if (!nome) { alert('Dê um apelido para a planta!'); return; }

    btn.innerText = "Obtendo localização..."; btn.disabled = true;
    const coords = await obterLocalizacaoGPS();

    btn.innerText = "Criando ficha...";

    const payload = {
        nome_apelido: nome,
        especie_identificada: especie,
        localizacao: local,
        latitude: coords.lat,
        longitude: coords.lon,
        possui_sensor: check,
        mac_sensor: check ? mac : null
    };

    apiFetch('/api/plantas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    .then(async res => {
        if (!res.ok) throw new Error(await res.text());
        return res.json();
    })
    .then(plantaSalva => {
        const plantaId = plantaSalva.id || plantaSalva.planta_id;

        if (fotoTriagemBlob) {
            btn.innerText = "Gerando análise inicial...";
            const fd = new FormData();
            fd.append('foto', fotoTriagemBlob, 'triagem.jpg');
            fd.append('planta_id', plantaId);

            return apiFetch('/api/diagnostico', { method: 'POST', body: fd })
            .then(async resDiag => {
                if (!resDiag.ok) throw new Error(await resDiag.text());
                return { plantaId, nome };
            });
        }
        return { plantaId, nome };
    })
    .then(dados => {
        document.getElementById('input-nome').value = '';
        document.getElementById('input-local').value = '';
        document.getElementById('input-especie').value = '';
        document.getElementById('input-mac').value = '';
        document.getElementById('check-sensor').checked = false;
        document.getElementById('area-mac').classList.add('hidden');
        document.getElementById('status-cadastro').innerHTML = '';
        
        fotoTriagemBlob = null;
        btn.innerText = "Salvar e abrir ficha da planta"; 
        btn.disabled = false;

        abrirProntuario(dados.plantaId);
    })
    .catch(err => {
        alert("Falha: " + err.message);
        btn.innerText = "Salvar e abrir ficha da planta";
        btn.disabled = false;
    });
}

function obterLocalizacaoGPS() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) {
            resolve({ lat: null, lon: null });
        } else {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({ lat: position.coords.latitude, lon: position.coords.longitude });
                },
                () => {
                    resolve({ lat: null, lon: null });
                },
                { timeout: 6000 }
            );
        }
    });
}

async function enviarParaDiagnostico(formData) {
    formData.append('planta_id', plantaSelecionadaId);
    document.getElementById('titulo-prontuario').innerText = `A ler GPS e IA...`;

    const coords = await obterLocalizacaoGPS();
    if (coords.lat !== null && coords.lon !== null) {
        formData.append('lat', coords.lat);
        formData.append('lon', coords.lon);
    }

    document.getElementById('titulo-prontuario').innerText = `A analisar com IA...`;

    apiFetch('/api/diagnostico', { method: 'POST', body: formData })
    .then(res => {
        fecharCamera();
        document.getElementById('titulo-prontuario').innerText = `SintesIA`;

        if (res.ok) {
            buscarHistorico();
        } else {
            alert("Erro ao gerar laudo.");
        }
    }).catch(() => {
        fecharCamera();
        document.getElementById('titulo-prontuario').innerText = `SintesIA`;
        alert("Falha de ligação com a IA.");
    });
}

function processarUpload(event, modo) {
    const file = event.target.files[0];
    if (!file) return;

    modoCameraAtual = modo;

    if (modo === 'cadastro') {
        document.getElementById('status-cadastro').innerHTML = `<span class="px-3 py-1 rounded-full font-bold text-xs" style="background: var(--mineral); color: var(--ink-soft);">Processando imagem...</span>`;
    } else {
        document.getElementById('titulo-prontuario').innerText = "Analisando com IA...";
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
            const canvas = document.createElement('canvas');
            const MAX_DIMENSION = 800;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > MAX_DIMENSION) { height *= MAX_DIMENSION / width; width = MAX_DIMENSION; }
            } else {
                if (height > MAX_DIMENSION) { width *= MAX_DIMENSION / height; height = MAX_DIMENSION; }
            }

            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);

            canvas.toBlob(blob => {
                const formData = new FormData();
                formData.append('foto', blob, 'foto.jpg');

                if (modo === 'cadastro') {
                    fotoTriagemBlob = blob;
                    enviarParaIdentificacao(formData);
                } else {
                    enviarParaDiagnostico(formData);
                }
            }, 'image/jpeg', 0.7);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    event.target.value = '';
}

async function atualizarClimaAtual() {
    if (!plantaSelecionadaId) return;
    try {
        const res = await apiFetch(`/api/clima/${plantaSelecionadaId}`);
        if (res.ok) {
            const dados = await res.json();
            document.getElementById('hist-clima').innerText = dados.temperatura;
        }
    } catch (e) {
        console.error("Erro ao buscar clima atual:", e);
    }
}

// ==========================================
// Edição e exclusão de planta
// ==========================================
function abrirModalEditar() {
    const p = plantasGlobais.find(p => p.id === plantaSelecionadaId);
    if (!p) return;

    document.getElementById('edit-nome').value = p.nome || '';
    document.getElementById('edit-especie').value = p.especie || '';
    document.getElementById('edit-local').value = p.localizacao || '';
    document.getElementById('edit-sensor').checked = p.sensor;
    document.getElementById('edit-mac').value = p.mac_sensor || '';

    toggleEditMac();
    document.getElementById('modal-editar').classList.remove('hidden');
}

function fecharModalEditar() {
    document.getElementById('modal-editar').classList.add('hidden');
}

function toggleEditMac() {
    document.getElementById('edit-area-mac').classList.toggle('hidden', !document.getElementById('edit-sensor').checked);
}

function salvarEdicaoPlanta() {
    const nome = document.getElementById('edit-nome').value.trim();
    const especie = document.getElementById('edit-especie').value.trim();
    const local = document.getElementById('edit-local').value.trim();
    const sensor = document.getElementById('edit-sensor').checked;
    const mac = document.getElementById('edit-mac').value.trim();

    if (!nome) return alert('O apelido é obrigatório.');

    const btn = document.getElementById('btn-salvar-edicao');
    btn.innerText = "Salvando..."; btn.disabled = true;

    const payload = {
        nome_apelido: nome,
        especie_identificada: especie,
        localizacao: local,
        possui_sensor: sensor,
        mac_sensor: sensor ? mac : null
    };

    apiFetch(`/api/plantas/${plantaSelecionadaId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
    .then(res => {
        if (!res.ok) throw new Error("Erro na API");
        return res.json();
    })
    .then(() => {
        fecharModalEditar();

        const p = plantasGlobais.find(p => p.id === plantaSelecionadaId);
        if (p) {
            p.nome = nome;
            p.especie = especie;
            p.localizacao = local;
            p.sensor = sensor;
            p.mac_sensor = mac;
        }

        abrirProntuario(plantaSelecionadaId);
        carregarDashboard();
    })
    .catch(err => alert("Erro ao salvar: " + err))
    .finally(() => {
        btn.innerText = "Salvar"; btn.disabled = false;
    });
}

function excluirPlanta() {
    if (!confirm("Tem certeza que deseja excluir esta planta e todo o seu histórico? Esta ação não pode ser desfeita.")) {
        return;
    }

    const btn = document.getElementById('btn-excluir-planta');
    const textoOriginal = btn.innerText;
    btn.innerText = "Excluindo..."; 
    btn.disabled = true;

    apiFetch(`/api/plantas/${plantaSelecionadaId}`, {
        method: 'DELETE'
    })
    .then(res => {
        if (!res.ok) throw new Error("Erro na API ao excluir.");
        return res.json();
    })
    .then(() => {
        fecharModalEditar();
        plantasGlobais = plantasGlobais.filter(p => p.id !== plantaSelecionadaId);
        abrirTela('dashboard');
    })
    .catch(err => alert("Erro ao excluir: " + err))
    .finally(() => {
        btn.innerText = textoOriginal; 
        btn.disabled = false;
    });
}

// ==========================================
// Chat Botânico
// ==========================================
function carregarChat() {
    const planta = plantasGlobais.find(p => p.id === plantaSelecionadaId);
    document.getElementById('chat-nome-planta').innerText = planta ? `Sobre: ${planta.nome}` : 'Sobre a planta';
    
    const area = document.getElementById('chat-mensagens');
    area.innerHTML = `<div class="flex justify-center mt-4"><div class="animate-spin rounded-full h-6 w-6 border-b-2 border-[var(--chlorophyll-deep)]"></div></div>`;
    
    apiFetch(`/api/chat/${plantaSelecionadaId}`)
    .then(res => res.json())
    .then(mensagens => {
        area.innerHTML = '';
        if (mensagens.length === 0) {
            const nomeP = planta ? esc(planta.nome) : 'sua planta';
            area.innerHTML = `<div data-vazio="1" class="fp-saudacao"><span class="fp-saudacao-rot">Assistente SintesIA</span><div class="fg-bolha ia">Oi! Posso ajudar com dúvidas sobre a rega, a luz ou os cuidados com a sua ${nomeP}. O assistente usa os dados dos sensores e dos laudos para te responder.</div></div>`;
        } else {
            mensagens.forEach(m => renderizarBalaoChat(m.papel, m.texto));
            rolarChatParaFim();
        }
    })
    .catch(() => area.innerHTML = `<p class="text-xs text-center text-red-500">Erro ao carregar histórico.</p>`);
}

function renderizarBalaoChat(papel, texto) {
    const area = document.getElementById('chat-mensagens');
    const ehUsuario = papel === 'user';
    
    const textoFormatado = esc(texto).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
    
    const div = document.createElement('div');
    div.className = `flex ${ehUsuario ? 'justify-end' : 'justify-start'} fade-in`;
    const balao = document.createElement('div');
    balao.className = `fg-bolha ${ehUsuario ? 'eu' : 'ia'}`;
    balao.innerHTML = textoFormatado;
    div.appendChild(balao);
    area.appendChild(div);
}

function rolarChatParaFim() {
    const area = document.getElementById('chat-mensagens');
    area.scrollTo({ top: area.scrollHeight, behavior: 'smooth' });
}

function enviarMensagemChat(e) {
    e.preventDefault(); 
    const input = document.getElementById('input-chat');
    const texto = input.value.trim();
    if (!texto) return;

    const btn = document.getElementById('btn-enviar-chat');
    const area = document.getElementById('chat-mensagens');
    if (area.querySelector('[data-vazio]')) area.innerHTML = '';
    
    renderizarBalaoChat('user', texto);
    input.value = '';
    btn.disabled = true;
    btn.style.opacity = '0.5';
    rolarChatParaFim();

    const divDigitando = document.createElement('div');
    divDigitando.id = "chat-digitando";
    divDigitando.className = "flex justify-start fade-in";
    divDigitando.innerHTML = `<div class="max-w-[85%] p-3.5 rounded-2xl rounded-bl-sm border bg-white flex items-center gap-1.5" style="border-color: var(--stone-line);"><div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></div><div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0.1s"></div><div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0.2s"></div></div>`;
    area.appendChild(divDigitando);
    rolarChatParaFim();

    apiFetch(`/api/chat/${plantaSelecionadaId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: texto })
    })
    .then(res => res.json())
    .then(data => {
        document.getElementById('chat-digitando').remove();
        if (data.status === 'sucesso') {
            renderizarBalaoChat('model', data.resposta);
        } else {
            renderizarBalaoChat('model', "Erro ao processar resposta.");
        }
        rolarChatParaFim();
    })
    .catch(() => {
        document.getElementById('chat-digitando').remove();
        renderizarBalaoChat('model', "Falha de ligação com a IA.");
    })
    .finally(() => {
        btn.disabled = false;
        btn.style.opacity = '1';
        input.focus();
    });
}

// ==========================================
// Logout
// ==========================================
function fazerLogout() {
    document.getElementById('modal-logout').classList.remove('hidden');
}

function fecharModalLogout() {
    document.getElementById('modal-logout').classList.add('hidden');
}

function confirmarLogout() {
    localStorage.removeItem('sintesia_token');
    window.location.href = '/login';
}

// ==========================================
// Abertura animada (Splash Screen)
// ==========================================
(function () {
    const el = document.getElementById('splash');
    if (!el) return;
    const raiz = document.documentElement;
    if (raiz.classList.contains('sem-splash')) { el.remove(); return; }
    const meta = document.querySelector('meta[name="theme-color"]');

    const limpar = () => { if (el.isConnected) el.remove(); raiz.classList.remove('sp-travado'); if (meta) meta.setAttribute('content', '#F5F2EA'); };
    setTimeout(limpar, 14000);
    try { iniciar(); } catch (erro) { console.error('Abertura animada falhou:', erro); limpar(); }

    function iniciar() {
        try { sessionStorage.setItem('splashVista', '1'); } catch (e) {}
        raiz.classList.add('sp-travado');

        const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const NS = 'http://www.w3.org/2000/svg';
        const $ = (id) => document.getElementById(id);

        const caule = $('sp-caule'), trilha = $('sp-trilha-gota');
        const sensor = $('sp-sensor'), pulso = $('sp-pulso');
        const ondas = [$('sp-onda-a'), $('sp-onda-b')];
        const nome = $('sp-nome'), statusTxt = $('sp-status-texto');
        const LC = caule.getTotalLength(), LG = trilha.getTotalLength();
        caule.style.strokeDasharray = LC;
        caule.style.strokeDashoffset = LC;

        const lim = (v) => Math.min(1, Math.max(0, v));
        const suave = (v) => v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
        const saida = (v) => 1 - Math.pow(1 - v, 3);
        const mola = (v) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2); };

        const defs = [
            { pos: 0.30, lado:  1, L: 64, ang: 55 }, { pos: 0.40, lado: -1, L: 74, ang: 55 },
            { pos: 0.52, lado:  1, L: 76, ang: 50 }, { pos: 0.63, lado: -1, L: 66, ang: 46 },
            { pos: 0.74, lado:  1, L: 54, ang: 42 }, { pos: 0.84, lado: -1, L: 44, ang: 38 },
            { pos: 1.00, lado:  0, L: 34, ang: 0, s: 0.90 }
        ];
        const camada = $('sp-folhas');
        const fmt = (n) => n.toFixed(2);
        const folhas = defs.map((d) => {
            const B = caule.getPointAtLength(LC * d.pos);
            const B2 = caule.getPointAtLength(Math.min(LC, LC * d.pos + 1.5));
            const B1 = caule.getPointAtLength(Math.max(0, LC * d.pos - 1.5));
            let tx = B2.x - B1.x, ty = B2.y - B1.y;
            const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
            const a = (d.lado * d.ang) * Math.PI / 180;
            const dx = tx * Math.cos(a) - ty * Math.sin(a), dy = tx * Math.sin(a) + ty * Math.cos(a);
            const nx = -dy, ny = dx;
            const L = d.L, W = L * (d.lado === 0 ? 0.30 : 0.36);
            const P = (u, v) => [B.x + dx * L * u + nx * W * v, B.y + dy * L * u + ny * W * v];

            const g = document.createElementNS(NS, 'g');
            g.setAttribute('class', 'sp-folha');
            g.setAttribute('opacity', 0);

            const c = document.createElementNS(NS, 'path');
            c.setAttribute('class', 'contorno');
            const [p1, p2, tp, p3, p4] = [P(0.25, 1), P(0.75, 0.9), P(1, 0), P(0.75, -0.9), P(0.25, -1)];
            c.setAttribute('d', `M${fmt(B.x)} ${fmt(B.y)} C${fmt(p1[0])} ${fmt(p1[1])} ${fmt(p2[0])} ${fmt(p2[1])} ${fmt(tp[0])} ${fmt(tp[1])} C${fmt(p3[0])} ${fmt(p3[1])} ${fmt(p4[0])} ${fmt(p4[1])} ${fmt(B.x)} ${fmt(B.y)}Z`);
            g.appendChild(c);

            const linha = (a1, a2) => {
                const l = document.createElementNS(NS, 'path');
                l.setAttribute('class', 'veia');
                l.setAttribute('d', `M${fmt(a1[0])} ${fmt(a1[1])} L${fmt(a2[0])} ${fmt(a2[1])}`);
                g.appendChild(l);
            };
            const nodo = (pt, r, k) => {
                const n = document.createElementNS(NS, 'circle');
                n.setAttribute('class', 'sp-nodo');
                n.setAttribute('cx', fmt(pt[0])); n.setAttribute('cy', fmt(pt[1])); n.setAttribute('r', r);
                n.style.setProperty('--d', (k * 0.11).toFixed(2) + 's');
                g.appendChild(n);
            };

            const base = [B.x, B.y];
            linha(base, tp);
            let k = 0;
            [0.32, 0.55, 0.76].forEach((u) => {
                const m = P(u, 0);
                const w = Math.sin(Math.PI * Math.min(0.92, u + 0.06)) * 0.55;
                const s1 = P(u + 0.10, w), s2 = P(u + 0.10, -w);
                if (d.lado !== 0) { linha(m, s1); linha(m, s2); nodo(s1, 1.5, k++); nodo(s2, 1.5, k++); }
                nodo(m, 1.7, k++);
            });
            nodo(tp, 2, k++);

            camada.appendChild(g);
            return { g, B, s: d.s !== undefined ? d.s : d.pos, on: false };
        });

        let ultimoStatus = '';
        const dizer = (txt) => { if (txt !== ultimoStatus) { statusTxt.textContent = txt; ultimoStatus = txt; } };
        let dadosProntos = false;

        function quadro(t) {
            const es = saida(lim(t / 0.5));
            sensor.setAttribute('opacity', es.toFixed(3));
            sensor.setAttribute('transform', `translate(0 ${(-10 * (1 - es)).toFixed(2)})`);

            [[0.45, ondas[0]], [0.80, ondas[1]]].forEach(([t0, o]) => {
                const k = lim((t - t0) / 0.9);
                if (k <= 0 || k >= 1) { o.setAttribute('opacity', 0); return; }
                o.setAttribute('r', (4 + 34 * saida(k)).toFixed(1));
                o.setAttribute('opacity', (0.7 * (1 - k)).toFixed(2));
            });

            const kg = lim((t - 0.75) / 0.55);
            const p = suave(lim((t - 1.30) / 1.70));
            let pt = null;
            if (p > 0) pt = caule.getPointAtLength(LC * p);
            else if (kg > 0) pt = trilha.getPointAtLength(LG * suave(kg));
            if (pt) {
                pulso.setAttribute('opacity', 1);
                pulso.setAttribute('transform', `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})`);
            }
            caule.style.strokeDashoffset = (LC * (1 - p)).toFixed(2);

            folhas.forEach((f) => {
                const k = lim((p - f.s) / 0.14);
                if (k <= 0) { f.g.setAttribute('opacity', 0); return; }
                const escAnim = 0.2 + 0.8 * mola(k);
                f.g.setAttribute('opacity', lim(k * 2).toFixed(2));
                f.g.setAttribute('transform', `translate(${f.B.x.toFixed(2)} ${f.B.y.toFixed(2)}) scale(${escAnim.toFixed(3)}) translate(${(-f.B.x).toFixed(2)} ${(-f.B.y).toFixed(2)})`);
                if (k >= 1 && !f.on) { f.on = true; f.g.classList.add('on'); }
            });

            if (t >= 2.55) nome.classList.add('visivel');

            if (t < 1.3) dizer('Conectando ao servidor');
            else if (!(dadosProntos && t >= 3.0)) dizer('Lendo os sensores');
            else dizer('Tudo pronto');
        }

        let revelando = false, encerrado = false;
        const T_MIN = 3.6, T_MAX = 8;
        function fim() {
            encerrado = true;
            el.remove();
            raiz.classList.remove('sp-travado');
            if (meta) meta.setAttribute('content', '#F5F2EA');
        }
        function revelar() {
            revelando = true;
            dizer('Tudo pronto');
            const r = pulso.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            el.style.setProperty('--x', cx + 'px');
            el.style.setProperty('--y', cy + 'px');
            if (semMovimento) { el.classList.add('some'); setTimeout(fim, 380); return; }
            const alvo = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 120;
            el.classList.add('revelando');
            const dur = 1000, ini = performance.now();
            (function passo(agora) {
                const k = lim((agora - ini) / dur);
                el.style.setProperty('--r', (alvo * suave(k)).toFixed(1) + 'px');
                if (k < 1 && !encerrado) requestAnimationFrame(passo); else if (!encerrado) fim();
            })(ini);
        }
        function pular() {
            if (revelando || encerrado) return;
            revelando = true; encerrado = true;
            el.classList.add('some');
            setTimeout(() => { el.remove(); raiz.classList.remove('sp-travado'); if (meta) meta.setAttribute('content', '#F5F2EA'); }, 360);
        }
        el.addEventListener('click', pular);

        document.addEventListener('app:dados', () => { dadosProntos = true; }, { once: true });

        if (semMovimento) {
            quadro(4); 
            setTimeout(() => { if (!revelando && !encerrado) revelar(); }, 900);
            return;
        }

        let t0 = null;
        (function loop(agora) {
            if (encerrado || revelando) return;
            if (t0 === null) t0 = agora;
            const t = (agora - t0) / 1000;
            quadro(t);
            if (t >= T_MIN && (dadosProntos || t >= T_MAX)) { revelar(); return; }
            requestAnimationFrame(loop);
        })(performance.now());
    }
})();


// ==========================================
// Controle da Sidebar Retrátil (Desktop)
// ==========================================
function aplicarEstadoSidebar(recolhida) {
    document.body.classList.toggle('sidebar-recolhida', recolhida);
    const btn = document.getElementById('btn-toggle-sidebar');
    if (btn) {
        btn.setAttribute('aria-expanded', String(!recolhida));
        btn.title = recolhida ? 'Expandir menu' : 'Recolher menu';
    }
}

function alternarSidebar() {
    const recolhida = !document.body.classList.contains('sidebar-recolhida');
    localStorage.setItem('sintesia_sidebar_recolhida', recolhida ? '1' : '0');
    aplicarEstadoSidebar(recolhida);
}

aplicarEstadoSidebar(localStorage.getItem('sintesia_sidebar_recolhida') === '1');

function enviarPerguntaRapida(texto) {
    const input = document.getElementById('input-chat');
    const btn = document.getElementById('btn-enviar-chat');
    if (!input || !btn) return;
    input.value = texto;
    btn.click();
}

// ==========================================
// Ficha da planta: sensor, estado, pets e migalhas
// ==========================================
const LIMITE_SOLO_SECO = 30; // % — abaixo disso a planta precisa de água

function pintarSensorFicha(planta) {
    const box = document.getElementById('detalhe-sensor');
    const sub = document.getElementById('detalhe-sensor-sub');
    const estado = document.getElementById('pront-estado');
    if (!box || !planta) return;

    let rotulo = '', classe = '';
    if (planta.sensor) {
        const v = planta.umidade_atual;
        const tem = v !== null && v !== undefined && v !== '';
        const seco = tem && Number(v) < LIMITE_SOLO_SECO;
        box.className = 'fp-leitura ' + (seco ? 'seco' : 'ok');
        box.innerHTML = `<span class="rot">${ICONE_GOTA}<span>Umidade do solo</span></span><strong>${tem ? v + '%' : '—'}</strong>`;
        if (sub) sub.textContent = tem ? 'Sensor ativo · leitura atual' : 'Sensor ativo · aguardando leitura';
        if (tem) { rotulo = seco ? 'Precisa de água' : 'Solo úmido'; classe = seco ? 'terra' : 'verde'; }
        else { rotulo = 'Aguardando leitura'; classe = 'cinza'; }
    } else {
        box.className = 'fp-leitura off';
        box.innerHTML = `<span class="rot">${ICONE_TOMADA}<span>Sem sensor conectado</span></span><strong>—</strong>`;
        if (sub) sub.textContent = 'Conecte um sensor em “Alterar dados”.';
        rotulo = 'Sem sensor'; classe = 'cinza';
    }
    if (estado) {
        estado.style.display = '';
        estado.className = 'fp-chip ' + classe;
        estado.innerHTML = `${ICONE_GOTA}<span>${rotulo}</span>`;
    }
}

function pintarTagPet(planta) {
    const tag = document.getElementById('detalhe-pet');
    if (!tag) return;
    tag.removeAttribute('style');
    if (planta.toxica_pets === true) {
        tag.className = 'fp-chip terra';
        tag.innerHTML = `${ICONE_PET}<span>Tóxica para cães e gatos</span>`;
    } else if (planta.toxica_pets === false) {
        tag.className = 'fp-chip verde';
        tag.innerHTML = `${ICONE_PET}<span>Segura para cães e gatos</span>`;
    } else {
        tag.className = 'fp-chip cinza';
        tag.innerHTML = `${ICONE_PET}<span>Toxicidade não verificada</span>`;
    }
}

function atualizarMigalhas(tela) {
    const c2 = document.getElementById('crumb-2');
    const c3w = document.getElementById('crumb-3-wrap');
    const c3 = document.getElementById('crumb-3');
    if (!c2 || !c3w || !c3) return;
    let seg2 = 'Minhas plantas', seg3 = '';
    if (tela === 'cadastro') seg3 = 'Nova planta';
    else if (tela === 'perfil') seg2 = 'Meu perfil';
    else if (tela === 'prontuario') {
        const p = (typeof plantasGlobais !== 'undefined') ? plantasGlobais.find(x => x.id === plantaSelecionadaId) : null;
        seg3 = p && p.nome ? `Ficha de ${p.nome}` : 'Ficha da planta';
    }
    c2.textContent = seg2;
    c3.textContent = seg3;
    c3w.style.display = seg3 ? 'inline-flex' : 'none';
    c2.classList.toggle('atual', !seg3);
    c3.classList.toggle('atual', !!seg3);
}

function atualizarPillOnline() {
    const pill = document.getElementById('pill-online');
    if (!pill) return;
    const on = navigator.onLine;
    pill.className = 'fp-chip ' + (on ? 'verde' : 'cinza');
    pill.innerHTML = `<i class="live-dot"></i><span>${on ? 'Online' : 'Offline'}</span>`;
}
window.addEventListener('online', atualizarPillOnline);
window.addEventListener('offline', atualizarPillOnline);
atualizarPillOnline();