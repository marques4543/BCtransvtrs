// =============================================
// SISTEMA DE AUTENTICAÇÃO
// =============================================

class AuthSystem {
    constructor() {
        this.currentUser = null;
        this.users = JSON.parse(localStorage.getItem('bctrans_users')) || [];
        this.initializeDefaultUsers();
    }

    initializeDefaultUsers() {
        if (this.users.length === 0) {
            this.users = [
                { 
                    id: 1, 
                    email: 'admin@bctrans.com', 
                    password: 'admin123', 
                    name: 'Administrador Sistema', 
                    role: 'admin',
                    matricula: 'ADM001',
                    setor: 'Administração'
                },
                { 
                    id: 2, 
                    email: 'motorista@bctrans.com', 
                    password: 'motorista123', 
                    name: 'João Silva - Motorista', 
                    role: 'user',
                    matricula: 'MOT001',
                    setor: 'Operações'
                },
                { 
                    id: 3, 
                    email: 'patrulheiro@bctrans.com', 
                    password: 'patrulheiro123', 
                    name: 'Maria Santos - Patrulheira', 
                    role: 'user',
                    matricula: 'PAT001',
                    setor: 'Patrulhamento'
                }
            ];
            this.saveUsers();
        }
    }

    login(email, password) {
        const user = this.users.find(u => u.email === email && u.password === password);
        if (user) {
            this.currentUser = { ...user };
            // Remover password do objeto salvo por segurança
            const userToSave = { ...user };
            delete userToSave.password;
            localStorage.setItem('bctrans_current_user', JSON.stringify(userToSave));
            return { success: true, user: userToSave };
        }
        return { success: false, error: 'Email ou senha inválidos' };
    }

    logout() {
        this.currentUser = null;
        localStorage.removeItem('bctrans_current_user');
    }

    getCurrentUser() {
        if (!this.currentUser) {
            const savedUser = localStorage.getItem('bctrans_current_user');
            if (savedUser) {
                this.currentUser = JSON.parse(savedUser);
            }
        }
        return this.currentUser;
    }

    isAdmin() {
        const user = this.getCurrentUser();
        return user && user.role === 'admin';
    }

    isUser() {
        const user = this.getCurrentUser();
        return user && user.role === 'user';
    }

    getAllUsers() {
        return this.users.map(user => {
            const userCopy = { ...user };
            delete userCopy.password; // Não retornar senhas
            return userCopy;
        });
    }

    addUser(userData) {
        const newUser = {
            id: Date.now(),
            ...userData,
            role: 'user' // Novos usuários são sempre 'user' por padrão
        };
        
        // Verificar se email já existe
        if (this.users.find(u => u.email === newUser.email)) {
            return { success: false, error: 'Email já cadastrado' };
        }

        this.users.push(newUser);
        this.saveUsers();
        return { success: true, user: newUser };
    }

    saveUsers() {
        localStorage.setItem('bctrans_users', JSON.stringify(this.users));
    }
}

// =============================================
// SISTEMA PRINCIPAL DE CONTROLE DE VIATURAS
// =============================================

class ControleViaturas {
    constructor() {
        this.auth = new AuthSystem();
        this.viaturas = JSON.parse(localStorage.getItem('bctrans_viaturas')) || [];
        this.turnos = JSON.parse(localStorage.getItem('bctrans_turnos')) || [];
        this.abastecimentos = JSON.parse(localStorage.getItem('bctrans_abastecimentos')) || [];
        this.turnoAtivo = JSON.parse(localStorage.getItem('bctrans_turno_ativo')) || null;
        this.viaturaSelecionada = null;
        this.filtroAtivo = '';
        this.periodoAtivo = '';
        
        this.init();
    }

    init() {
        console.log('🚓 Iniciando Sistema BCTRANS...');
        
        this.bindEvents();
        this.atualizarDataHora();
        this.checkAuth();
        
        // Atualizar data/hora a cada segundo
        setInterval(() => this.atualizarDataHora(), 1000);
    }

    checkAuth() {
        const currentUser = this.auth.getCurrentUser();
        if (currentUser) {
            this.showApp();
        } else {
            this.showLogin();
        }
    }

    bindEvents() {
        // Login
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleLogin();
        });

        // Formulários principais
        document.getElementById('viaturaForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addViatura();
        });

        document.getElementById('inicioForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.iniciarTurno();
        });

        document.getElementById('abastecimentoForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.registrarAbastecimento();
        });

        document.getElementById('fimForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.finalizarTurno();
        });

        // Configurar data atual para abastecimento
        this.setCurrentDateTime();
    }

    // ==================== AUTENTICAÇÃO ====================
    handleLogin() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        
        const result = this.auth.login(email, password);
        
        if (result.success) {
            this.showApp();
            this.showNotification('Login realizado com sucesso!', 'success');
        } else {
            document.getElementById('loginError').textContent = result.error;
            this.showNotification(result.error, 'error');
        }
    }

    showLogin() {
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('appContainer').style.display = 'none';
    }

    showApp() {
        const user = this.auth.getCurrentUser();
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('appContainer').style.display = 'block';
        
        // Atualizar informações do usuário
        document.getElementById('userName').textContent = user.name;
        document.getElementById('userRole').textContent = user.role === 'admin' ? '👑 Administrador' : '👤 Usuário';
        
        // Controlar acesso baseado no tipo de usuário
        this.controlAccess();
        
        // Carregar dados
        this.carregarViaturasSelect();
        this.renderAllData();
        
        // Se há turno ativo do usuário atual, carregar
        if (this.turnoAtivo && this.turnoAtivo.userId === user.id) {
            this.carregarTurnoAtivo();
        }
    }

    controlAccess() {
        const isAdmin = this.auth.isAdmin();
        const adminSection = document.getElementById('adminSection');
        
        if (isAdmin) {
            adminSection.style.display = 'block';
        } else {
            adminSection.style.display = 'none';
            
            // Preencher automaticamente o nome do usuário nos formulários
            const user = this.auth.getCurrentUser();
            document.getElementById('motorista').value = user.name;
            document.getElementById('patrulheiro').value = user.name;
        }
    }

    // ==================== VIATURAS ====================
    addViatura() {
        if (!this.auth.isAdmin()) {
            this.showNotification('Apenas administradores podem cadastrar viaturas.', 'error');
            return;
        }

        const viatura = {
            id: Date.now().toString(),
            prefixo: document.getElementById('prefixo').value.toUpperCase().trim(),
            modelo: document.getElementById('modelo').value.trim(),
            placa: document.getElementById('placa').value.toUpperCase().trim(),
            ano: parseInt(document.getElementById('ano').value),
            combustivel: document.getElementById('combustivel').value,
            equipamentos: document.getElementById('equipamentos').value.trim(),
            status: 'Ativa',
            kmAtual: 0,
            dataCadastro: new Date().toLocaleString('pt-BR'),
            userId: this.auth.getCurrentUser().id
        };

        // Validações
        if (!viatura.prefixo) {
            this.showNotification('Prefixo é obrigatório!', 'error');
            return;
        }

        if (this.viaturas.some(v => v.prefixo === viatura.prefixo)) {
            this.showNotification('Já existe uma viatura com este prefixo!', 'error');
            return;
        }

        if (this.viaturas.some(v => v.placa === viatura.placa)) {
            this.showNotification('Já existe uma viatura com esta placa!', 'error');
            return;
        }

        this.viaturas.push(viatura);
        this.saveToLocalStorage();
        this.carregarViaturasSelect();
        this.renderAllData();
        this.clearForm('viaturaForm');
        
        this.showNotification(`Viatura ${viatura.prefixo} cadastrada com sucesso!`, 'success');
    }

    carregarViaturasSelect() {
        const select = document.getElementById('selectViatura');
        select.innerHTML = '<option value="">Selecione uma viatura</option>';
        
        this.viaturas.forEach(viatura => {
            if (viatura.status === 'Ativa') {
                const option = document.createElement('option');
                option.value = viatura.id;
                option.textContent = `${viatura.prefixo} - ${viatura.modelo} (${viatura.placa})`;
                select.appendChild(option);
            }
        });

        // Se há turno ativo, selecionar a viatura
        if (this.turnoAtivo) {
            select.value = this.turnoAtivo.viaturaId;
            this.carregarDadosViatura();
        }
    }

    carregarDadosViatura() {
        const select = document.getElementById('selectViatura');
        const viaturaId = select.value;
        
        if (viaturaId) {
            this.viaturaSelecionada = this.viaturas.find(v => v.id === viaturaId);
            
            if (this.viaturaSelecionada) {
                document.getElementById('kmInicial').value = this.viaturaSelecionada.kmAtual;
                document.getElementById('abastecimentoViatura').value = this.viaturaSelecionada.prefixo;
            }
        } else {
            this.viaturaSelecionada = null;
        }
    }

    // ==================== TURNOS ====================
    iniciarTurno() {
        if (!this.viaturaSelecionada) {
            this.showNotification('Selecione uma viatura primeiro!', 'error');
            return;
        }

        const dataInicio = new Date();
        const user = this.auth.getCurrentUser();
        
        const turno = {
            id: Date.now().toString(),
            viaturaId: this.viaturaSelecionada.id,
            viaturaPrefixo: this.viaturaSelecionada.prefixo,
            viaturaPlaca: this.viaturaSelecionada.placa,
            motorista: document.getElementById('motorista').value.trim().toUpperCase(),
            patrulheiro: document.getElementById('patrulheiro').value.trim().toUpperCase(),
            kmInicial: parseFloat(document.getElementById('kmInicial').value),
            avariaInicial: document.getElementById('avariaInicial').value === 'sim',
            avariaInicialDesc: document.getElementById('avariaInicialDesc').value.trim(),
            dataInicio: dataInicio.toISOString(),
            dataInicioFormatada: dataInicio.toLocaleString('pt-BR'),
            userId: user.id,
            userName: user.name,
            status: 'ativo'
        };

        // Validações
        if (!turno.motorista || !turno.patrulheiro) {
            this.showNotification('Preencha os nomes do motorista e patrulheiro!', 'error');
            return;
        }

        if (turno.kmInicial < this.viaturaSelecionada.kmAtual) {
            this.showNotification('KM inicial não pode ser menor que o KM atual da viatura!', 'error');
            return;
        }

        this.turnoAtivo = turno;
        this.saveToLocalStorage();

        // Atualizar KM atual da viatura
        const viaturaIndex = this.viaturas.findIndex(v => v.id === this.viaturaSelecionada.id);
        this.viaturas[viaturaIndex].kmAtual = turno.kmInicial;
        this.saveToLocalStorage();

        // Atualizar interface
        document.getElementById('fimTurno').style.display = 'block';
        document.getElementById('inicioTurno').style.display = 'none';
        this.atualizarInfoTurno();

        this.showNotification(`Turno iniciado para viatura ${turno.viaturaPrefixo}!`, 'success');
    }

    finalizarTurno() {
        if (!this.turnoAtivo) {
            this.showNotification('Não há turno ativo!', 'error');
            return;
        }

        const dataFim = new Date();
        const kmFinal = parseFloat(document.getElementById('kmFinal').value);

        // Validações
        if (kmFinal <= this.turnoAtivo.kmInicial) {
            this.showNotification('KM final deve ser maior que o KM inicial!', 'error');
            return;
        }

        const turnoFinalizado = {
            ...this.turnoAtivo,
            kmFinal: kmFinal,
            avariaFinal: document.getElementById('avariaFinal').value === 'sim',
            avariaFinalDesc: document.getElementById('avariaFinalDesc').value.trim(),
            dataFim: dataFim.toISOString(),
            dataFimFormatada: dataFim.toLocaleString('pt-BR'),
            status: 'finalizado',
            kmRodado: (kmFinal - this.turnoAtivo.kmInicial).toFixed(1)
        };

        // Atualizar KM atual da viatura
        const viaturaIndex = this.viaturas.findIndex(v => v.id === this.turnoAtivo.viaturaId);
        this.viaturas[viaturaIndex].kmAtual = turnoFinalizado.kmFinal;

        // Adicionar ao histórico
        this.turnos.push(turnoFinalizado);
        this.turnoAtivo = null;
        this.saveToLocalStorage();

        // Resetar interface
        document.getElementById('fimTurno').style.display = 'none';
        document.getElementById('inicioTurno').style.display = 'block';
        this.clearForm('inicioForm');
        this.clearForm('fimForm');
        this.toggleAvariaInicial();
        this.toggleAvariaFinal();

        this.renderAllData();
        this.carregarDadosViatura();

        this.showNotification(`Turno finalizado! KM rodado: ${turnoFinalizado.kmRodado} km`, 'success');
    }

    carregarTurnoAtivo() {
        if (this.turnoAtivo) {
            const viatura = this.viaturas.find(v => v.id === this.turnoAtivo.viaturaId);
            if (viatura) {
                this.viaturaSelecionada = viatura;
                document.getElementById('selectViatura').value = viatura.id;
                this.atualizarInfoTurno();
                document.getElementById('fimTurno').style.display = 'block';
                document.getElementById('inicioTurno').style.display = 'none';
            }
        }
    }

    atualizarInfoTurno() {
        if (this.turnoAtivo) {
            document.getElementById('infoViatura').textContent = this.turnoAtivo.viaturaPrefixo;
            document.getElementById('infoMotorista').textContent = this.turnoAtivo.motorista;
            document.getElementById('infoPatrulheiro').textContent = this.turnoAtivo.patrulheiro;
            document.getElementById('infoKmInicial').textContent = this.turnoAtivo.kmInicial;
            document.getElementById('infoDataInicio').textContent = this.turnoAtivo.dataInicioFormatada;
        }
    }

    // ==================== ABASTECIMENTO ====================
    registrarAbastecimento() {
        if (!this.viaturaSelecionada && !this.turnoAtivo) {
            this.showNotification('Selecione uma viatura ou inicie um turno primeiro!', 'error');
            return;
        }

        const viaturaId = this.turnoAtivo ? this.turnoAtivo.viaturaId : this.viaturaSelecionada.id;
        const viaturaPrefixo = this.turnoAtivo ? this.turnoAtivo.viaturaPrefixo : this.viaturaSelecionada.prefixo;

        const litros = parseFloat(document.getElementById('litros').value);
        const valor = parseFloat(document.getElementById('valor').value);

        // Validações
        if (litros <= 0) {
            this.showNotification('Quantidade de litros deve ser maior que zero!', 'error');
            return;
        }

        if (valor <= 0) {
            this.showNotification('Valor deve ser maior que zero!', 'error');
            return;
        }

        const abastecimento = {
            id: Date.now().toString(),
            viaturaId: viaturaId,
            viaturaPrefixo: viaturaPrefixo,
            data: document.getElementById('dataAbastecimento').value,
            dataFormatada: new Date(document.getElementById('dataAbastecimento').value).toLocaleString('pt-BR'),
            litros: litros,
            valor: valor,
            tipoCombustivel: document.getElementById('tipoCombustivel').value,
            valorLitro: (valor / litros).toFixed(3),
            userId: this.auth.getCurrentUser().id,
            userName: this.auth.getCurrentUser().name
        };

        this.abastecimentos.push(abastecimento);
        this.saveToLocalStorage();
        this.renderAllData();
        this.clearForm('abastecimentoForm');
        this.setCurrentDateTime();

        this.showNotification(`Abastecimento de ${litros}L registrado com sucesso!`, 'success');
    }

    // ==================== FILTROS ====================
    aplicarFiltroRapido() {
        const filtroInput = document.getElementById('filtroGeral');
        const periodoSelect = document.getElementById('filtroPeriodo');
        
        this.filtroAtivo = filtroInput.value.toLowerCase().trim();
        this.periodoAtivo = periodoSelect.value;
        
        // Mostrar/ocultar período personalizado
        const periodoPersonalizado = document.getElementById('periodoPersonalizado');
        periodoPersonalizado.style.display = this.periodoAtivo === 'personalizado' ? 'block' : 'none';
        
        this.renderTurnos();
        this.renderAbastecimentos();
        
        // Destacar campo de filtro quando ativo
        if (this.filtroAtivo || this.periodoAtivo) {
            filtroInput.classList.add('filtro-ativo');
        } else {
            filtroInput.classList.remove('filtro-ativo');
        }
    }

    filtrarTurnos(turnos) {
        if (!this.filtroAtivo && !this.periodoAtivo) {
            return turnos;
        }

        const user = this.auth.getCurrentUser();
        const isAdmin = this.auth.isAdmin();

        return turnos.filter(turno => {
            // Usuários normais só veem seus próprios dados
            if (!isAdmin && turno.userId !== user.id) {
                return false;
            }

            // Filtro por texto
            if (this.filtroAtivo) {
                const textoMatch = 
                    turno.motorista.toLowerCase().includes(this.filtroAtivo) ||
                    turno.patrulheiro.toLowerCase().includes(this.filtroAtivo) ||
                    turno.viaturaPrefixo.toLowerCase().includes(this.filtroAtivo) ||
                    turno.viaturaPlaca.toLowerCase().includes(this.filtroAtivo);
                
                if (!textoMatch) {
                    return false;
                }
            }

            // Filtro por período
            if (this.periodoAtivo) {
                const dataTurno = new Date(turno.dataInicio);
                
                switch (this.periodoAtivo) {
                    case 'hoje':
                        if (!this.ehMesmoDia(dataTurno, new Date())) return false;
                        break;
                    case 'semana':
                        if (!this.ehMesmaSemana(dataTurno, new Date())) return false;
                        break;
                    case 'mes':
                        if (!this.ehMesmoMes(dataTurno, new Date())) return false;
                        break;
                    case 'personalizado':
                        const dataInicio = document.getElementById('filtroDataInicio').value;
                        const dataFim = document.getElementById('filtroDataFim').value;
                        
                        if (dataInicio && dataFim) {
                            const dataTurnoStr = dataTurno.toISOString().split('T')[0];
                            if (dataTurnoStr < dataInicio || dataTurnoStr > dataFim) {
                                return false;
                            }
                        }
                        break;
                }
            }

            return true;
        });
    }

    filtrarAbastecimentos(abastecimentos) {
        if (!this.filtroAtivo && !this.periodoAtivo) {
            return abastecimentos;
        }

        const user = this.auth.getCurrentUser();
        const isAdmin = this.auth.isAdmin();

        return abastecimentos.filter(abs => {
            // Usuários normais só veem seus próprios dados
            if (!isAdmin && abs.userId !== user.id) {
                return false;
            }

            // Filtro por texto
            if (this.filtroAtivo) {
                const textoMatch = 
                    abs.viaturaPrefixo.toLowerCase().includes(this.filtroAtivo);
                
                if (!textoMatch) {
                    return false;
                }
            }

            // Filtro por período
            if (this.periodoAtivo) {
                const dataAbs = new Date(abs.data);
                
                switch (this.periodoAtivo) {
                    case 'hoje':
                        if (!this.ehMesmoDia(dataAbs, new Date())) return false;
                        break;
                    case 'semana':
                        if (!this.ehMesmaSemana(dataAbs, new Date())) return false;
                        break;
                    case 'mes':
                        if (!this.ehMesmoMes(dataAbs, new Date())) return false;
                        break;
                    case 'personalizado':
                        const dataInicio = document.getElementById('filtroDataInicio').value;
                        const dataFim = document.getElementById('filtroDataFim').value;
                        
                        if (dataInicio && dataFim) {
                            const dataAbsStr = dataAbs.toISOString().split('T')[0];
                            if (dataAbsStr < dataInicio || dataAbsStr > dataFim) {
                                return false;
                            }
                        }
                        break;
                }
            }

            return true;
        });
    }

    limparFiltros() {
        document.getElementById('filtroGeral').value = '';
        document.getElementById('filtroPeriodo').value = '';
        document.getElementById('filtroDataInicio').value = '';
        document.getElementById('filtroDataFim').value = '';
        document.getElementById('periodoPersonalizado').style.display = 'none';
        
        this.filtroAtivo = '';
        this.periodoAtivo = '';
        
        document.getElementById('filtroGeral').classList.remove('filtro-ativo');
        
        this.renderTurnos();
        this.renderAbastecimentos();
        
        this.showNotification('Filtros limpos!', 'info');
    }

    // ==================== RENDERIZAÇÃO ====================
    renderAllData() {
        this.renderViaturas();
        this.renderTurnos();
        this.renderAbastecimentos();
        this.updateStats();
    }

    renderViaturas() {
        const container = document.getElementById('listaViaturas');
        const isAdmin = this.auth.isAdmin();
        const userId = this.auth.getCurrentUser().id;

        let viaturasParaExibir = this.viaturas;
        
        // Usuários normais só veem viaturas que eles cadastraram ou usaram
        if (!isAdmin) {
            // Buscar viaturas que o usuário usou em turnos
            const viaturasUsadas = this.turnos
                .filter(t => t.userId === userId)
                .map(t => t.viaturaId);
            
            viaturasParaExibir = this.viaturas.filter(v => 
                v.userId === userId || viaturasUsadas.includes(v.id)
            );
        }

        if (viaturasParaExibir.length === 0) {
            container.innerHTML = '<p class="no-data">Nenhuma viatura encontrada.</p>';
            return;
        }

        container.innerHTML = viaturasParaExibir.map(viatura => `
            <div class="viatura-item">
                <div class="viatura-header">
                    <span class="prefixo">${viatura.prefixo}</span>
                    <span class="status status-${viatura.status.toLowerCase()}">${viatura.status}</span>
                </div>
                <div class="viatura-info">
                    <div><strong>Modelo:</strong> ${viatura.modelo}</div>
                    <div><strong>Placa:</strong> ${viatura.placa}</div>
                    <div><strong>Ano:</strong> ${viatura.ano}</div>
                    <div><strong>KM Atual:</strong> ${viatura.kmAtual.toLocaleString('pt-BR')}</div>
                    <div><strong>Combustível:</strong> ${viatura.combustivel}</div>
                    ${isAdmin ? `<div><strong>Cadastrado por:</strong> ${this.getUserName(viatura.userId)}</div>` : ''}
                </div>
                ${viatura.equipamentos ? `<div><strong>Equipamentos:</strong> ${viatura.equipamentos}</div>` : ''}
                <div class="viatura-footer">
                    <small><strong>Data Cadastro:</strong> ${viatura.dataCadastro}</small>
                </div>
            </div>
        `).join('');
    }

    renderTurnos() {
        const container = document.getElementById('listaTurnos');
        let turnosFiltrados = this.filtrarTurnos(this.turnos);
        turnosFiltrados = turnosFiltrados.sort((a, b) => new Date(b.dataInicio) - new Date(a.dataInicio));
        
        // Informação sobre resultados filtrados
        let infoFiltro = '';
        const totalTurnos = turnosFiltrados.length;
        
        if (this.filtroAtivo || this.periodoAtivo) {
            infoFiltro = `<div class="resultados-info">
                🔍 Mostrando ${totalTurnos} turno(s) filtrado(s)
                ${this.filtroAtivo ? `• Busca: "${this.filtroAtivo}"` : ''}
                ${this.periodoAtivo ? `• Período: ${this.obterDescricaoPeriodo()}` : ''}
            </div>`;
        }
        
        if (totalTurnos === 0) {
            const mensagem = this.filtroAtivo || this.periodoAtivo ? 
                'Nenhum turno encontrado com os filtros aplicados.' : 
                'Nenhum turno registrado.';
            container.innerHTML = `<p class="no-data">${mensagem}</p>`;
            return;
        }

        // Agrupar turnos por data
        const turnosPorData = {};
        turnosFiltrados.forEach(turno => {
            const data = new Date(turno.dataInicio).toLocaleDateString('pt-BR');
            if (!turnosPorData[data]) {
                turnosPorData[data] = [];
            }
            turnosPorData[data].push(turno);
        });

        let html = infoFiltro;
        Object.keys(turnosPorData).sort((a, b) => new Date(b) - new Date(a)).forEach(data => {
            html += `
                <div class="turno-group">
                    <div class="turno-group-header">📅 ${data}</div>
                    <div class="turno-group-content">
            `;
            
            turnosPorData[data].forEach(turno => {
                const kmRodado = turno.kmFinal ? (turno.kmFinal - turno.kmInicial).toFixed(1) : 'Em andamento';
                const isAdmin = this.auth.isAdmin();
                
                html += `
                    <div class="turno-item">
                        <div class="viatura-header">
                            <span class="prefixo">${turno.viaturaPrefixo}</span>
                            <span class="status status-${turno.status}">${turno.status.toUpperCase()}</span>
                        </div>
                        <div class="turno-data">
                            <strong>Início:</strong> ${turno.dataInicioFormatada}
                            ${turno.dataFimFormatada ? `<br><strong>Fim:</strong> ${turno.dataFimFormatada}` : ''}
                        </div>
                        <div class="turno-info">
                            <div><strong>Motorista:</strong> ${turno.motorista}</div>
                            <div><strong>Patrulheiro:</strong> ${turno.patrulheiro}</div>
                            <div><strong>Placa:</strong> ${turno.viaturaPlaca}</div>
                            <div><strong>KM:</strong> ${turno.kmInicial} → ${turno.kmFinal || '?'} (${kmRodado} km)</div>
                            ${isAdmin ? `<div><strong>Registrado por:</strong> ${turno.userName}</div>` : ''}
                            ${turno.avariaInicial ? `<div class="avaria"><strong>⚠️ Avaria Inicial:</strong> ${turno.avariaInicialDesc}</div>` : ''}
                            ${turno.avariaFinal ? `<div class="avaria"><strong>⚠️ Avaria Final:</strong> ${turno.avariaFinalDesc}</div>` : ''}
                        </div>
                    </div>
                `;
            });
            
            html += `</div></div>`;
        });

        container.innerHTML = html;
    }

    renderAbastecimentos() {
        const container = document.getElementById('listaAbastecimentos');
        let abastecimentosFiltrados = this.filtrarAbastecimentos(this.abastecimentos);
        abastecimentosFiltrados = abastecimentosFiltrados.sort((a, b) => new Date(b.data) - new Date(a.data));
        
        // Informação sobre resultados filtrados
        let infoFiltro = '';
        const totalAbastecimentos = abastecimentosFiltrados.length;
        
        if (this.filtroAtivo || this.periodoAtivo) {
            infoFiltro = `<div class="resultados-info">
                🔍 Mostrando ${totalAbastecimentos} abastecimento(s) filtrado(s)
                ${this.filtroAtivo ? `• Busca: "${this.filtroAtivo}"` : ''}
                ${this.periodoAtivo ? `• Período: ${this.obterDescricaoPeriodo()}` : ''}
            </div>`;
        }
        
        if (totalAbastecimentos === 0) {
            const mensagem = this.filtroAtivo || this.periodoAtivo ? 
                'Nenhum abastecimento encontrado com os filtros aplicados.' : 
                'Nenhum abastecimento registrado.';
            container.innerHTML = `<p class="no-data">${mensagem}</p>`;
            return;
        }

        container.innerHTML = infoFiltro + abastecimentosFiltrados.map(abs => {
            const isAdmin = this.auth.isAdmin();
            
            return `
                <div class="abastecimento-item">
                    <div class="viatura-header">
                        <span class="prefixo">${abs.viaturaPrefixo}</span>
                        <span class="status">${abs.tipoCombustivel}</span>
                    </div>
                    <div class="abastecimento-info">
                        <div><strong>Data:</strong> ${abs.dataFormatada}</div>
                        <div><strong>Litros:</strong> ${abs.litros} L</div>
                        <div><strong>Valor Total:</strong> R$ ${abs.valor.toFixed(2)}</div>
                        <div><strong>Preço/L:</strong> R$ ${abs.valorLitro}</div>
                        ${isAdmin ? `<div><strong>Registrado por:</strong> ${abs.userName}</div>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    updateStats() {
        const user = this.auth.getCurrentUser();
        const isAdmin = this.auth.isAdmin();
        
        let totalViaturas = this.viaturas.length;
        let totalTurnos = this.turnos.length;
        let totalAbastecimentos = this.abastecimentos.length;

        // Usuários normais só veem suas estatísticas
        if (!isAdmin) {
            totalViaturas = this.viaturas.filter(v => v.userId === user.id).length;
            totalTurnos = this.turnos.filter(t => t.userId === user.id).length;
            totalAbastecimentos = this.abastecimentos.filter(a => a.userId === user.id).length;
        }

        document.getElementById('totalViaturas').textContent = totalViaturas;
        document.getElementById('turnosAtivos').textContent = this.turnoAtivo ? 1 : 0;
        document.getElementById('totalAbastecimentos').textContent = totalAbastecimentos;
    }

    // ==================== UTILITÁRIOS ====================
    atualizarDataHora() {
        const agora = new Date();
        const dataHoraFormatada = agora.toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        const dataHoraElement = document.getElementById('dataHoraAtual');
        if (dataHoraElement) {
            dataHoraElement.textContent = dataHoraFormatada;
        }
    }

    setCurrentDateTime() {
        const now = new Date();
        // Ajustar para o fuso horário local
        const timezoneOffset = now.getTimezoneOffset() * 60000;
        const localISOTime = new Date(now - timezoneOffset).toISOString().slice(0, 16);
        document.getElementById('dataAbastecimento').value = localISOTime;
    }

    toggleAvariaInicial() {
        const avariaSelect = document.getElementById('avariaInicial');
        const descGroup = document.getElementById('avariaInicialDescGroup');
        descGroup.style.display = avariaSelect.value === 'sim' ? 'block' : 'none';
    }

    toggleAvariaFinal() {
        const avariaSelect = document.getElementById('avariaFinal');
        const descGroup = document.getElementById('avariaFinalDescGroup');
        descGroup.style.display = avariaSelect.value === 'sim' ? 'block' : 'none';
    }

    trocarViatura() {
        if (this.turnoAtivo) {
            this.showNotification('Finalize o turno atual antes de trocar de viatura!', 'warning');
            return;
        }
        
        document.getElementById('selectViatura').value = '';
        this.viaturaSelecionada = null;
        this.clearForm('inicioForm');
        this.toggleAvariaInicial();
        
        this.showNotification('Viatura desselecionada. Você pode escolher outra viatura.', 'info');
    }

    clearForm(formId) {
        document.getElementById(formId).reset();
        
        // Manter KM inicial se houver viatura selecionada
        if (formId === 'inicioForm' && this.viaturaSelecionada) {
            document.getElementById('kmInicial').value = this.viaturaSelecionada.kmAtual;
        }
        
        // Manter data atual no abastecimento
        if (formId === 'abastecimentoForm') {
            this.setCurrentDateTime();
        }
    }

    saveToLocalStorage() {
        localStorage.setItem('bctrans_viaturas', JSON.stringify(this.viaturas));
        localStorage.setItem('bctrans_turnos', JSON.stringify(this.turnos));
        localStorage.setItem('bctrans_abastecimentos', JSON.stringify(this.abastecimentos));
        localStorage.setItem('bctrans_turno_ativo', JSON.stringify(this.turnoAtivo));
    }

    // ==================== FUNÇÕES AUXILIARES ====================
    getUserName(userId) {
        const user = this.auth.users.find(u => u.id == userId);
        return user ? user.name : 'N/A';
    }

    ehMesmoDia(data1, data2) {
        return data1.toDateString() === data2.toDateString();
    }

    ehMesmaSemana(data1, data2) {
        const inicioSemana = new Date(data2);
        inicioSemana.setDate(data2.getDate() - data2.getDay());
        inicioSemana.setHours(0, 0, 0, 0);
        
        const fimSemana = new Date(inicioSemana);
        fimSemana.setDate(inicioSemana.getDate() + 6);
        fimSemana.setHours(23, 59, 59, 999);
        
        return data1 >= inicioSemana && data1 <= fimSemana;
    }

    ehMesmoMes(data1, data2) {
        return data1.getMonth() === data2.getMonth() && 
               data1.getFullYear() === data2.getFullYear();
    }

    obterDescricaoPeriodo() {
        switch (this.periodoAtivo) {
            case 'hoje': return 'Hoje';
            case 'semana': return 'Esta semana';
            case 'mes': return 'Este mês';
            case 'personalizado': 
                const inicio = document.getElementById('filtroDataInicio').value;
                const fim = document.getElementById('filtroDataFim').value;
                return inicio && fim ? `${inicio} a ${fim}` : 'Personalizado';
            default: return '';
        }
    }

    showNotification(mensagem, tipo = 'info') {
        // Criar notificação
        const notification = document.createElement('div');
        notification.className = `notification notification-${tipo}`;
        notification.innerHTML = `
            <span class="notification-icon">${this.getNotificationIcon(tipo)}</span>
            <span class="notification-message">${mensagem}</span>
            <button class="notification-close" onclick="this.parentElement.remove()">×</button>
        `;

        // Adicionar estilos se não existirem
        if (!document.querySelector('#notification-styles')) {
            const styles = document.createElement('style');
            styles.id = 'notification-styles';
            styles.textContent = `
                .notification {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: white;
                    padding: 15px 20px;
                    border-radius: 10px;
                    box-shadow: 0 5px 15px rgba(0,0,0,0.2);
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 10000;
                    max-width: 400px;
                    border-left: 4px solid #1e3c72;
                    animation: slideInRight 0.3s ease-out;
                }
                .notification-success { border-left-color: #28a745; }
                .notification-error { border-left-color: #dc3545; }
                .notification-warning { border-left-color: #ffc107; }
                .notification-info { border-left-color: #17a2b8; }
                .notification-close {
                    background: none;
                    border: none;
                    font-size: 18px;
                    cursor: pointer;
                    padding: 0;
                    width: auto;
                    color: #666;
                }
                .notification-icon { font-size: 18px; }
                @keyframes slideInRight {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
            `;
            document.head.appendChild(styles);
        }

        document.body.appendChild(notification);

        // Auto-remover após 5 segundos
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }

    getNotificationIcon(tipo) {
        const icons = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️'
        };
        return icons[tipo] || 'ℹ️';
    }

    // ==================== GERENCIAMENTO DE USUÁRIOS (ADMIN) ====================
    openUserManagement() {
        if (!this.auth.isAdmin()) {
            this.showNotification('Acesso restrito a administradores!', 'error');
            return;
        }

        const modal = document.getElementById('userModal');
        const userList = document.getElementById('userList');
        
        const users = this.auth.getAllUsers();
        userList.innerHTML = users.map(user => `
            <div class="user-item">
                <div class="user-details">
                    <strong>${user.name}</strong>
                    <div class="user-info">
                        <span>${user.email}</span>
                        <span class="user-role-badge ${user.role}">${user.role === 'admin' ? '👑 Admin' : '👤 Usuário'}</span>
                        <span>Matrícula: ${user.matricula}</span>
                        <span>Setor: ${user.setor}</span>
                    </div>
                </div>
            </div>
        `).join('');

        modal.style.display = 'block';
    }

    closeUserManagement() {
        document.getElementById('userModal').style.display = 'none';
    }

    openAddUserForm() {
        // Implementação simplificada - em produção seria um formulário completo
        const email = prompt('Email do novo usuário:');
        const name = prompt('Nome completo:');
        const matricula = prompt('Matrícula:');
        const setor = prompt('Setor:');
        const password = 'senha123'; // Senha padrão

        if (email && name && matricula && setor) {
            const result = this.auth.addUser({
                email,
                name,
                matricula,
                setor,
                password
            });

            if (result.success) {
                this.showNotification(`Usuário ${name} cadastrado com sucesso!`, 'success');
                this.openUserManagement(); // Recarregar lista
            } else {
                this.showNotification(result.error, 'error');
            }
        }
    }

    openReports() {
        if (!this.auth.isAdmin()) {
            this.showNotification('Acesso restrito a administradores!', 'error');
            return;
        }
        
        // Em produção, isso geraria relatórios em PDF/Excel
        this.showNotification('Relatórios administrativos - Em desenvolvimento', 'info');
    }
}

// =============================================
// FUNÇÕES GLOBAIS
// =============================================

let controleViaturas;

// Inicializar quando o DOM estiver carregado
document.addEventListener('DOMContentLoaded', function() {
    controleViaturas = new ControleViaturas();
});

// Funções de UI
function toggleAvariaInicial() {
    controleViaturas.toggleAvariaInicial();
}

function toggleAvariaFinal() {
    controleViaturas.toggleAvariaFinal();
}

function carregarDadosViatura() {
    controleViaturas.carregarDadosViatura();
}

function trocarViatura() {
    controleViaturas.trocarViatura();
}

function openTab(tabName) {
    // Esconder todas as tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remover active de todos os botões
    document.querySelectorAll('.tab-button').forEach(button => {
        button.classList.remove('active');
    });
    
    // Mostrar tab selecionada
    document.getElementById(tabName).classList.add('active');
    
    // Ativar botão
    event.currentTarget.classList.add('active');
}

// Funções de Filtros
function aplicarFiltroRapido() {
    controleViaturas.aplicarFiltroRapido();
}

function limparFiltros() {
    controleViaturas.limparFiltros();
}

// Funções de Modal
function openUserManagement() {
    controleViaturas.openUserManagement();
}

function closeUserManagement() {
    controleViaturas.closeUserManagement();
}

function openAddUserForm() {
    controleViaturas.openAddUserForm();
}

function openReports() {
    controleViaturas.openReports();
}

// Logout
function logout() {
    if (confirm('Tem certeza que deseja sair do sistema?')) {
        controleViaturas.auth.logout();
        location.reload();
    }
}

// Fechar modal clicando fora
window.onclick = function(event) {
    const modal = document.getElementById('userModal');
    if (event.target === modal) {
        closeUserManagement();
    }
}

// Prevenir envio de formulários com Enter
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        const focused = document.activeElement;
        if (focused && focused.form) {
            e.preventDefault();
        }
    }
});