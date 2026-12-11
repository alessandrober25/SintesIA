document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('authForm');
    const inputUsername = document.getElementById('username');
    const inputIdentificador = document.getElementById('identificador');
    const inputSenha = document.getElementById('senha');
    
    const campoUsername = document.getElementById('campo-username');
    const campoIdentificador = document.getElementById('campo-identificador');
    const campoSenha = document.getElementById('campo-senha');
    
    const labelIdentificador = document.getElementById('label-identificador');
    const labelSenha = document.getElementById('label-senha');
    
    const tituloTela = document.getElementById('titulo-tela');
    const subtituloTela = document.getElementById('subtitulo-tela');
    const btnSubmit = document.getElementById('btnSubmit');
    const btnToggleMode = document.getElementById('btnToggleMode');
    const btnEsqueciSenha = document.getElementById('btnEsqueciSenha');
    const mensagemAviso = document.getElementById('mensagemAviso');
    const rodape = document.getElementById('rodape');

    // Estados possíveis: 'login', 'cadastro', 'esqueci_senha', 'redefinir_senha'
    let estadoAtual = 'login'; 
    
    // Verifica se veio do e-mail com um token de recuperação
    const urlParams = new URLSearchParams(window.location.search);
    const resetToken = urlParams.get('reset_token');
    
    if (resetToken) {
        mudarEstado('redefinir_senha');
    }

    function atualizarChecklistSenha(val) {
        const regras = [
            { id: 'req-tam', ok: val.length >= 8 && val.length <= 64, txt: 'Entre 8 e 64 caracteres' },
            { id: 'req-letra', ok: /[a-zA-Z]/.test(val), txt: 'Pelo menos uma letra' },
            { id: 'req-num', ok: /\d/.test(val), txt: 'Pelo menos um número' },
            { id: 'req-esp', ok: /[@$!%*?&#\-_]/.test(val), txt: 'Um símbolo especial (ex: @, !, #, $)' }
        ];
        regras.forEach(r => {
            const el = document.getElementById(r.id);
            if (!el) return;
            el.textContent = `${r.ok ? '✓' : '○'} ${r.txt}`;
            el.style.color = r.ok ? 'var(--green-deep)' : 'var(--ink-soft)';
            el.style.fontWeight = r.ok ? '700' : '500';
        });
    }

    inputSenha.addEventListener('input', (e) => {
        if (estadoAtual === 'cadastro' || estadoAtual === 'redefinir_senha') {
            atualizarChecklistSenha(e.target.value);
        }
    });

    function mostrarAviso(msg, tipo = 'erro') {
        mensagemAviso.textContent = msg;
        mensagemAviso.className = `text-sm text-center font-bold p-3 rounded-xl mb-4 ${tipo === 'erro' ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`;
        mensagemAviso.classList.remove('hidden');
    }

    function esconderAviso() {
        mensagemAviso.classList.add('hidden');
    }

    function mudarEstado(novoEstado) {
        estadoAtual = novoEstado;
        esconderAviso();
        form.reset();

        // Limpa o feedback de disponibilidade e reabilita o botão (ele ficava travado ao sair do cadastro com erro)
        btnSubmit.disabled = false;
        ['username', 'identificador'].forEach(id => {
            document.getElementById('icone-' + id).innerHTML = '';
            document.getElementById('msg-' + id).classList.add('hidden');
        });

        campoUsername.classList.add('hidden');
        campoIdentificador.classList.remove('hidden');
        campoSenha.classList.remove('hidden');
        btnEsqueciSenha.classList.remove('hidden');
        rodape.classList.remove('hidden');
        inputIdentificador.required = true;
        inputSenha.required = true;
        inputUsername.required = false;

        if (estadoAtual === 'login') {
            tituloTela.textContent = "Bem-vindo";
            subtituloTela.textContent = "Entre com o seu Username ou E-mail";
            labelIdentificador.textContent = "E-mail ou Username";
            inputIdentificador.type = "text";
            btnSubmit.textContent = "Entrar";
            btnToggleMode.textContent = "Não tem conta? Cadastre-se";
            document.getElementById('dica-senha').classList.add('hidden');
            
        } else if (estadoAtual === 'cadastro') {
            tituloTela.textContent = "Criar Conta";
            subtituloTela.textContent = "Monitorização inteligente de plantas";
            campoUsername.classList.remove('hidden');
            labelIdentificador.textContent = "E-mail";
            inputIdentificador.type = "email";
            inputUsername.required = true;
            btnEsqueciSenha.classList.add('hidden');
            btnSubmit.textContent = "Cadastrar";
            btnToggleMode.textContent = "Já tem conta? Entre aqui";
            document.getElementById('dica-senha').classList.remove('hidden');
            
        } else if (estadoAtual === 'esqueci_senha') {
            tituloTela.textContent = "Recuperar Senha";
            subtituloTela.textContent = "Enviaremos um link para o seu e-mail";
            campoSenha.classList.add('hidden');
            inputSenha.required = false;
            labelIdentificador.textContent = "Seu E-mail";
            inputIdentificador.type = "email";
            btnSubmit.textContent = "Enviar Link";
            btnToggleMode.textContent = "Voltar ao Login";
            
        } else if (estadoAtual === 'redefinir_senha') {
            tituloTela.textContent = "Nova Senha";
            subtituloTela.textContent = "Digite a sua nova senha de segurança";
            campoIdentificador.classList.add('hidden');
            inputIdentificador.required = false;
            btnEsqueciSenha.classList.add('hidden');
            rodape.classList.add('hidden');
            labelSenha.textContent = "Nova Senha";
            btnSubmit.textContent = "Salvar Nova Senha";
            document.getElementById('dica-senha').classList.add('hidden');
        }
    }

    btnToggleMode.addEventListener('click', () => {
        if (estadoAtual === 'login') mudarEstado('cadastro');
        else mudarEstado('login');
    });

    btnEsqueciSenha.addEventListener('click', () => {
        mudarEstado('esqueci_senha');
    });


    // Ícones SVG para Feedback Visual
    const iconLoading = `<svg class="animate-spin h-5 w-5 text-slate-400" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;
    const iconCheck = `<svg class="h-5 w-5 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;
    const iconX = `<svg class="h-5 w-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>`;

    // Função de Debounce (aguarda o utilizador parar de digitar)
    let debounceTimer;
    function debounce(callback, delay) {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(callback, delay);
    }

    // Função universal de verificação na API
    async function checarDisponibilidade(tipo, valor, elIcone, elMsg) {
        if (!valor || estadoAtual !== 'cadastro') {
            elIcone.innerHTML = '';
            elMsg.classList.add('hidden');
            return;
        }

        if (tipo === 'username' && !valor.length < 3) {
            elIcone.innerHTML = iconX;
            elMsg.textContent = 'Mínimo de 3 caracteres';
            elMsg.className = 'text-[10px] font-bold mt-1 ml-1 text-red-500';
            btnSubmit.disabled = true;
            return;
        }

        // Se for e-mail, faz uma validação básica de formato primeiro
        if (tipo === 'email' && !valor.includes('@')) {
            elIcone.innerHTML = iconX;
            elMsg.textContent = 'Formato de e-mail inválido';
            elMsg.className = 'text-[10px] font-bold mt-1 ml-1 text-red-500';
            btnSubmit.disabled = true;
            return;
        }

        elIcone.innerHTML = iconLoading;
        elMsg.classList.add('hidden');

        try {
            const res = await fetch(`/api/validar-${tipo}?${tipo}=${encodeURIComponent(valor)}`);
            const data = await res.json();

            if (data.disponivel) {
                elIcone.innerHTML = iconCheck;
                elMsg.textContent = `${tipo === 'username' ? 'Username' : 'E-mail'} disponível!`;
                elMsg.className = 'text-[10px] font-bold mt-1 ml-1 text-emerald-600';
                btnSubmit.disabled = false;
            } else {
                elIcone.innerHTML = iconX;
                elMsg.textContent = `${tipo === 'username' ? 'Username' : 'E-mail'} já está em uso.`;
                elMsg.className = 'text-[10px] font-bold mt-1 ml-1 text-red-500';
                btnSubmit.disabled = true;
            }
        } catch (e) {
            elIcone.innerHTML = '';
        }
    }

    // Listeners de Input em Tempo Real
    inputUsername.addEventListener('input', (e) => {
        debounce(() => {
            checarDisponibilidade('username', e.target.value.trim(), document.getElementById('icone-username'), document.getElementById('msg-username'));
        }, 500);
    });

    inputIdentificador.addEventListener('input', (e) => {
        if (estadoAtual === 'cadastro') {
            debounce(() => {
                checarDisponibilidade('email', e.target.value.trim(), document.getElementById('icone-identificador'), document.getElementById('msg-identificador'));
            }, 500);
        }
    });
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        esconderAviso();
        btnSubmit.disabled = true;
        const textoOriginal = btnSubmit.textContent;
        btnSubmit.textContent = 'Processando...';

        try {
            if (estadoAtual === 'login') {
                const formData = new URLSearchParams();
                formData.append('username', inputIdentificador.value.trim()); // O FastAPI OAuth2 aceita username aqui
                formData.append('password', inputSenha.value.trim());

                const res = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: formData
                });

                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.detail || 'Falha no login');
                }
                const data = await res.json();
                localStorage.setItem('sintesia_token', data.access_token);
                window.location.href = '/';

            } else if (estadoAtual === 'cadastro') {
                const res = await fetch('/api/registrar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: inputUsername.value.trim(),
                        email: inputIdentificador.value.trim(),
                        senha: inputSenha.value.trim()
                    })
                });

                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.detail || 'Erro ao criar conta');
                }
                mostrarAviso('Conta criada! Verifique a sua caixa de e-mail para ativar.', 'sucesso');
                setTimeout(() => mudarEstado('login'), 3000);

            } else if (estadoAtual === 'esqueci_senha') {
                const res = await fetch('/api/esqueci-senha', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: inputIdentificador.value.trim() })
                });
                if (!res.ok) throw new Error('Erro ao solicitar recuperação.');
                mostrarAviso('Se o e-mail existir, receberá um link em breve.', 'sucesso');

            } else if (estadoAtual === 'redefinir_senha') {
                const res = await fetch('/api/redefinir-senha', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        token: resetToken, 
                        nova_senha: inputSenha.value.trim() 
                    })
                });
                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.detail || 'Erro ao redefinir.');
                }
                mostrarAviso('Senha atualizada com sucesso! Faça o login.', 'sucesso');
                setTimeout(() => {
                    window.location.href = '/login'; // Limpa o token da URL
                }, 2000);
            }

        } catch (error) {
            mostrarAviso(error.message, 'erro');
        } finally {
            btnSubmit.disabled = false;
            btnSubmit.textContent = textoOriginal;
        }
    });
});