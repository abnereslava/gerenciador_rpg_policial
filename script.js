const MAX_TEAMS = 7;
const MAX_MEMBERS = 7;
const TEAM_COLORS = ["#ff5252", "#448aff", "#69f0ae", "#ffd740", "#e040fb", "#ffab40", "#b2ebf2"];

// TABULEIRO CONFIG
const MAP_COLS = 11;
const MAP_ROWS = 8;

function generateId() {
    return 'id_' + Math.random().toString(36).substr(2, 9);
}

let gameState = {
    time: "22:00",
    weather: "Limpo",
    round: 1,
    teams: [], 
    pendingTeamIds: [], 
    currentTurnTeams: [],
    logs: [],
    mapData: {
        bgImage: "",
        gridColor: "preto",
        tokenOpacity: "visivel"
    }
};

let memberToTransfer = null;
let tempSelectedTeams = []; 
let draggedTokenId = null;

// ==========================================
// SISTEMA DE COMPRESSÃO INTELIGENTE DE IMAGENS
// ==========================================
function processImageBase64(file, maxSize, callback) {
    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            let w = img.width; let h = img.height;
            if (w > maxSize || h > maxSize) {
                if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
                else { w = Math.round(w * maxSize / h); h = maxSize; }
            }
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            
            let mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            let quality = mimeType === 'image/jpeg' ? 0.8 : undefined; 
            
            callback(canvas.toDataURL(mimeType, quality));
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// ==========================================
// MAPA TÁTICO E CONTROLES VISUAIS
// ==========================================
function initTacticalGrid() {
    const grid = document.getElementById('tactical-grid');
    const topRuler = document.getElementById('grid-coords-top');
    const sideRuler = document.getElementById('grid-coords-side');
    
    grid.innerHTML = ''; topRuler.innerHTML = ''; sideRuler.innerHTML = '';

    for (let i = 0; i < MAP_COLS; i++) {
        let letra = String.fromCharCode(65 + i);
        let div = document.createElement('div');
        div.className = 'ruler-cell'; div.innerText = letra;
        topRuler.appendChild(div);
    }

    for (let i = 0; i < MAP_ROWS; i++) {
        let div = document.createElement('div');
        div.className = 'ruler-cell'; div.innerText = i + 1;
        sideRuler.appendChild(div);
    }

    for (let y = 0; y < MAP_ROWS; y++) {
        for (let x = 0; x < MAP_COLS; x++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            cell.dataset.x = x;
            cell.dataset.y = y;
            cell.addEventListener('dragover', handleDragOver);
            cell.addEventListener('dragleave', handleDragLeave);
            cell.addEventListener('drop', handleDropGrid);
            grid.appendChild(cell);
        }
    }
}

function openMapModal() {
    document.getElementById('modal-map').style.display = 'flex';
    
    const grid = document.getElementById('tactical-grid');
    if(gameState.mapData.bgImage) {
        grid.style.backgroundImage = `url('${gameState.mapData.bgImage}')`;
    } else {
        grid.style.backgroundImage = '';
    }
    
    setMapGridClass(gameState.mapData.gridColor || 'preto');
    setTokenOpacityClass(gameState.mapData.tokenOpacity || 'visivel');

    const zoomSelect = document.getElementById('zoom-select');
    const uploadList = document.getElementById('token-upload-list');
    zoomSelect.innerHTML = '<option value="all">Visão Geral (Sem Zoom)</option>';
    uploadList.innerHTML = '';

    gameState.teams.forEach((team, idx) => {
        zoomSelect.innerHTML += `<option value="${team.id}">${team.name}</option>`;
        
        const color = TEAM_COLORS[idx % TEAM_COLORS.length];
        uploadList.innerHTML += `
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #444; padding-bottom: 5px;">
                <span style="font-size: 0.85em; color: ${color};">🛡️ ${team.name}</span>
                <div class="upload-btn-wrapper" style="width: auto;">
                    <button class="btn-small" style="background: #444;">📁 Imagem</button>
                    <input type="file" accept="image/*" onchange="loadTokenImage(event, '${team.id}')">
                </div>
            </div>
        `;
    });

    renderTokens();
    applyZoom(); 
}

function closeMapModal() {
    document.getElementById('modal-map').style.display = 'none';
}

function loadMapBackground(event) {
    const file = event.target.files[0];
    if (!file) return;
    processImageBase64(file, 1200, (base64Str) => {
        gameState.mapData.bgImage = base64Str;
        document.getElementById('tactical-grid').style.backgroundImage = `url('${base64Str}')`;
    });
}

function clearMapBackground() {
    gameState.mapData.bgImage = "";
    document.getElementById('tactical-grid').style.backgroundImage = '';
}

function loadTokenImage(event, teamId) {
    const file = event.target.files[0];
    if (!file) return;
    processImageBase64(file, 250, (base64Str) => {
        const team = gameState.teams.find(t => t.id === teamId);
        if(team) team.tokenImage = base64Str;
        renderTokens();
    });
}

// Toggle da Grade
function setMapGridClass(colorState) {
    const grid = document.getElementById('tactical-grid');
    const btn = document.getElementById('btn-toggle-grid');
    grid.className = `tactical-grid grid-${colorState}`;
    btn.innerText = `Grade: ${colorState.charAt(0).toUpperCase() + colorState.slice(1)}`;
    gameState.mapData.gridColor = colorState;
}

function toggleMapGrid() {
    let current = gameState.mapData.gridColor || 'preto';
    if (current === 'preto') setMapGridClass('branco');
    else if (current === 'branco') setMapGridClass('oculto');
    else setMapGridClass('preto');
}

// Toggle da Opacidade dos Tokens
function setTokenOpacityClass(state) {
    const modalMap = document.getElementById('modal-map');
    const btn = document.getElementById('btn-toggle-tokens');
    
    modalMap.classList.remove('tokens-visivel', 'tokens-semi', 'tokens-oculto');
    modalMap.classList.add(`tokens-${state}`);
    
    if (state === 'visivel') btn.innerText = "Tokens: Visíveis";
    else if (state === 'semi') btn.innerText = "Tokens: Semi-transparentes";
    else if (state === 'oculto') btn.innerText = "Tokens: Invisíveis";
    
    gameState.mapData.tokenOpacity = state;
}

function toggleTokenOpacity() {
    let current = gameState.mapData.tokenOpacity || 'visivel';
    if (current === 'visivel') setTokenOpacityClass('semi');
    else if (current === 'semi') setTokenOpacityClass('oculto');
    else setTokenOpacityClass('visivel');
}

function applyZoom() {
    const teamId = document.getElementById('zoom-select').value;
    const layout = document.getElementById('board-layout');
    const container = document.getElementById('map-scroll-container');

    if (teamId === 'all') {
        layout.style.width = '100%';
    } else {
        const team = gameState.teams.find(t => t.id === teamId);
        if (!team || team.x === undefined) {
            document.getElementById('zoom-select').value = 'all';
            layout.style.width = '100%';
            return alert("A equipe selecionada está fora do tabuleiro (na reserva).");
        }

        layout.style.width = '215%'; 
        
        setTimeout(() => {
            const grid = document.getElementById('tactical-grid');
            const cellW = grid.offsetWidth / MAP_COLS;
            const cellH = grid.offsetHeight / MAP_ROWS;
            
            const targetX = (team.x * cellW) + (cellW/2) + 30;
            const targetY = (team.y * cellH) + (cellH/2) + 30;

            container.scrollLeft = targetX - (container.offsetWidth / 2);
            container.scrollTop = targetY - (container.offsetHeight / 2);
        }, 100);
    }
}

// Drag and Drop Lógica
function handleDragStart(e) {
    draggedTokenId = this.dataset.team;
    setTimeout(() => this.classList.add('dragging'), 0);
    e.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd() {
    this.classList.remove('dragging');
    draggedTokenId = null;
    document.querySelectorAll('.grid-cell').forEach(c => c.classList.remove('highlight-hover'));
    document.getElementById('token-reserve').classList.remove('highlight-hover');
}

function handleDragOver(e) {
    e.preventDefault();
    if(this.classList.contains('grid-cell') || this.id === 'token-reserve') this.classList.add('highlight-hover');
}

function handleDragLeave(e) {
    this.classList.remove('highlight-hover');
}

function handleDropGrid(e) {
    e.preventDefault(); this.classList.remove('highlight-hover');
    if (!draggedTokenId) return;

    if (this.querySelectorAll('.map-token').length > 0) {
        return alert("Espaço já ocupado por outra equipe.");
    }

    const team = gameState.teams.find(t => t.id === draggedTokenId);
    if(team) {
        team.x = parseInt(this.dataset.x);
        team.y = parseInt(this.dataset.y);
        renderTokens();
        applyZoom(); 
    }
}

function handleDropReserve(e) {
    e.preventDefault(); this.classList.remove('highlight-hover');
    if (!draggedTokenId) return;

    const team = gameState.teams.find(t => t.id === draggedTokenId);
    if(team) {
        team.x = undefined; team.y = undefined;
        renderTokens();
        applyZoom(); 
    }
}

function renderTokens() {
    document.querySelectorAll('.map-token').forEach(t => t.remove());
    const reserve = document.getElementById('token-reserve');
    const grid = document.getElementById('tactical-grid');

    gameState.teams.forEach((team, idx) => {
        const token = document.createElement('div');
        token.className = 'map-token';
        token.draggable = true;
        token.dataset.team = team.id;
        
        const color = TEAM_COLORS[idx % TEAM_COLORS.length];

        if (team.tokenImage) {
            token.classList.add('img-token');
            token.style.backgroundImage = `url('${team.tokenImage}')`;
        } else {
            token.classList.add('text-token');
            token.innerText = team.name.substring(0, 2).toUpperCase();
            token.style.borderColor = color;
        }

        const label = document.createElement('div');
        label.className = 'token-tooltip-label';
        label.innerText = team.name;
        token.appendChild(label);

        token.addEventListener('dragstart', handleDragStart);
        token.addEventListener('dragend', handleDragEnd);

        if (team.x !== undefined && team.y !== undefined) {
            const cell = Array.from(grid.children).find(c => parseInt(c.dataset.x) === team.x && parseInt(c.dataset.y) === team.y);
            if (cell) {
                token.style.position = 'absolute';
                cell.appendChild(token);
            } else {
                token.style.position = 'static';
                reserve.appendChild(token);
            }
        } else {
            token.style.position = 'static';
            reserve.appendChild(token);
        }
    });
}

// ==========================================
// FUNÇÕES RESTANTES (Mecânicas da UI)
// ==========================================
function updateBackground(timeStr) {
    const [hours] = timeStr.split(':').map(Number);
    let gradient = "";
    if (hours >= 5 && hours < 7) gradient = "linear-gradient(135deg, #1c1c3c, #ff7e5f)";
    else if (hours >= 7 && hours < 17) gradient = "linear-gradient(135deg, #2980b9, #6dd5fa)";
    else if (hours >= 17 && hours < 19) gradient = "linear-gradient(135deg, #ff9966, #ff5e62)";
    else if (hours >= 19 && hours <= 23) gradient = "linear-gradient(135deg, #0f2027, #203a43, #2c5364)";
    else gradient = "linear-gradient(135deg, #000000, #130f40)";
    document.body.style.background = gradient;
    document.body.style.backgroundAttachment = "fixed";
}

function getFormattedWeather(weather, time) {
    const [hours] = time.split(':').map(Number);
    const isNight = hours >= 18 || hours < 6;
    let icon = "";
    switch(weather) {
        case "Limpo": icon = isNight ? "🌙" : "☀️"; break;
        case "Nublado": icon = "☁️"; break;
        case "Garoa": icon = "🌦️"; break;
        case "Chuva forte": icon = "🌧️"; break;
        case "Tempestade": icon = "⛈️"; break;
        case "Nevoeiro": icon = "🌫️"; break;
    }
    return `${icon} ${weather}`;
}

function updateAttrTotal(memberId) {
    const memberDiv = document.getElementById(memberId);
    if (!memberDiv) return;
    const total = ['for','agi','vig','int','per','prs'].reduce((acc, key) => acc + (parseInt(memberDiv.querySelector(`.attr-${key}`).value) || 0), 0);
    const totalEl = document.getElementById(`total_${memberId}`);
    if (totalEl) {
        totalEl.innerText = `Total: ${total}/60`;
        if (total === 60) totalEl.style.color = '#28a745'; 
        else if (total < 60) totalEl.style.color = '#ffc107'; 
        else totalEl.style.color = '#dc3545'; 
    }
}

function generateMemberHTML(id, name = "", xp = 0, attrs = { for: 10, agi: 10, vig: 10, int: 10, per: 10, prs: 10 }) {
    const total = attrs.for + attrs.agi + attrs.vig + attrs.int + attrs.per + attrs.prs;
    let totalColor = total === 60 ? '#28a745' : (total < 60 ? '#ffc107' : '#dc3545');
    return `
        <div style="width: 100%; display: flex; gap: 12px; align-items: center;">
            <span>👤</span>
            <input type="text" placeholder="Nome do personagem" class="member-name" value="${name}" style="flex: 1;">
            <label style="color: #aaa; font-size: 1em;">XP: 
                <input type="number" class="member-xp" value="${xp}" min="0" max="100" style="width: 60px;">
            </label>
            <button class="btn-small" style="background: #ff9800; color: black;" onclick="openTransferModal('${id}')" title="Transferir">🔄 Transferir</button>
            <button class="btn-small" style="background: #dc3545;" onclick="removeElement('${id}')">X</button>
        </div>
        <div class="attributes-setup" style="display: flex; gap: 12px; width: 100%; flex-wrap: wrap; margin-top: 5px; font-size: 1em; align-items: center;">
            <label>FOR <input type="number" class="attr-for" value="${attrs.for}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <label>AGI <input type="number" class="attr-agi" value="${attrs.agi}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <label>VIG <input type="number" class="attr-vig" value="${attrs.vig}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <label>INT <input type="number" class="attr-int" value="${attrs.int}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <label>PER <input type="number" class="attr-per" value="${attrs.per}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <label>PRS <input type="number" class="attr-prs" value="${attrs.prs}" min="0" max="20" style="width: 50px; padding: 6px;" oninput="updateAttrTotal('${id}')"></label>
            <div style="margin-left: auto; font-weight: bold; color: ${totalColor}; padding: 0 10px; background: rgba(0,0,0,0.3); border-radius: 4px;" id="total_${id}">Total: ${total}/60</div>
        </div>
    `;
}

function addTeam() {
    if (document.querySelectorAll('.team-setup').length >= MAX_TEAMS) return alert(`Limite máximo de ${MAX_TEAMS} equipes.`);
    const teamId = generateId();
    const container = document.getElementById('teams-container');
    const teamDiv = document.createElement('div');
    teamDiv.className = 'team-setup'; teamDiv.id = teamId;
    teamDiv.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 1.2em;">🛡️</span>
            <input type="text" placeholder="Nome da equipe" class="team-name" style="width: 70%; font-weight: bold; font-size: 1.1em;">
            <button class="btn-small" style="background: #dc3545;" onclick="removeElement('${teamId}')">Remover equipe</button>
        </div>
        <div class="members-container" id="members_${teamId}"></div>
        <button class="btn-small" style="margin-top: 10px; background: #28a745;" onclick="addMember('${teamId}')">👤 + Adicionar personagem</button>
    `;
    container.appendChild(teamDiv); addMember(teamId); 
}

function addMember(teamId) {
    if (document.querySelectorAll(`#members_${teamId} .member-setup`).length >= MAX_MEMBERS) return alert(`Limite máximo de ${MAX_MEMBERS} personagens.`);
    const memberId = generateId();
    const container = document.getElementById(`members_${teamId}`);
    const memberDiv = document.createElement('div');
    memberDiv.className = 'member-setup'; memberDiv.id = memberId;
    memberDiv.innerHTML = generateMemberHTML(memberId);
    container.appendChild(memberDiv);
}

function removeElement(id) { const el = document.getElementById(id); if (el) el.remove(); }

function getBoundedValue(element, selector, max) {
    let val = parseInt(element.querySelector(selector).value);
    return isNaN(val) ? 0 : Math.max(0, Math.min(max, val));
}

function startGame() {
    gameState.time = document.getElementById('setup-time').value;
    gameState.weather = document.getElementById('setup-weather').value;
    updateBackground(gameState.time);
    
    const teamElements = document.querySelectorAll('.team-setup');
    if(teamElements.length === 0) return alert("Adicione pelo menos uma equipe!");

    let newTeams = []; let newPendingTeamIds = [];

    teamElements.forEach((teamEl) => {
        const tId = teamEl.id; 
        const teamName = teamEl.querySelector('.team-name').value || "Equipe";
        let teamObj = { id: tId, name: teamName, members: [] };
        let oldTeam = gameState.teams.find(t => t.id === tId);

        if (oldTeam) {
            teamObj.x = oldTeam.x; teamObj.y = oldTeam.y; teamObj.tokenImage = oldTeam.tokenImage;
        }

        const memberElements = teamEl.querySelectorAll('.member-setup');
        memberElements.forEach((memEl) => {
            const mId = memEl.id;
            const mName = memEl.querySelector('.member-name').value || "Personagem";
            let oldMember = oldTeam ? oldTeam.members.find(m => m.id === mId) : null;
            
            teamObj.members.push({ 
                id: mId, name: mName, 
                currentHp: oldMember ? oldMember.currentHp : 100, 
                xp: getBoundedValue(memEl, '.member-xp', 100), 
                attrs: {
                    for: getBoundedValue(memEl, '.attr-for', 20), agi: getBoundedValue(memEl, '.attr-agi', 20),
                    vig: getBoundedValue(memEl, '.attr-vig', 20), int: getBoundedValue(memEl, '.attr-int', 20),
                    per: getBoundedValue(memEl, '.attr-per', 20), prs: getBoundedValue(memEl, '.attr-prs', 20)
                } 
            });
        });

        if(teamObj.members.length > 0) {
            newTeams.push(teamObj);
            if (gameState.pendingTeamIds.includes(tId) || !oldTeam) newPendingTeamIds.push(tId);
        }
    });

    if(newTeams.length === 0) return alert("As equipes precisam ter personagens!");

    gameState.teams = newTeams;
    gameState.pendingTeamIds = newPendingTeamIds;
    gameState.currentTurnTeams = gameState.currentTurnTeams.filter(id => gameState.teams.some(t => t.id === id));
    if (gameState.currentTurnTeams.length === 0 && gameState.teams.length > 0) gameState.currentTurnTeams = gameState.teams.map(t => t.id); 

    document.getElementById('screen-setup').style.display = 'none';
    document.getElementById('screen-game').style.display = 'block';
    updateGameHeader(); renderGameTeams();
}

function updateGameHeader() {
    document.getElementById('game-time').innerText = gameState.time;
    document.getElementById('game-weather').innerText = getFormattedWeather(gameState.weather, gameState.time);
    document.getElementById('game-round').innerText = gameState.round;
    const pendingNames = gameState.pendingTeamIds.map(id => { const t = gameState.teams.find(team => team.id === id); return t ? t.name : ''; }).filter(n => n);
    document.getElementById('teams-pending-list').innerText = pendingNames.length > 0 ? pendingNames.join(' | ') : "✅ Nenhuma (Todos já agiram)";
}

function getStatusInfo(current) {
    if (current <= 0) return { text: "💀 Morto", class: "status-morto" };
    if (current < 40) return { text: "🩸 Grave. ferido", class: "status-grave" }; 
    if (current < 80) return { text: "🩹 Ferido", class: "status-ferido" };
    return { text: "💚 Saudável", class: "status-saudavel" };
}

function getRankInfo(xp) {
    if (xp < 20) return { name: "Recruta", level: 1, emoji: "🔰", color: "#81c784" }; 
    if (xp < 40) return { name: "Soldado", level: xp < 30 ? 2 : 3, emoji: "🪖", color: "#64b5f6" }; 
    if (xp < 60) return { name: "Cabo", level: xp < 50 ? 4 : 5, emoji: "🎖️", color: "#ba68c8" }; 
    if (xp < 80) return { name: "Sargento", level: xp < 70 ? 6 : 7, emoji: "👮", color: "#ffb74d" }; 
    if (xp < 95) return { name: "Tenente", level: xp < 90 ? 8 : 9, emoji: "🦅", color: "#e0e0e0" }; 
    return { name: "Capitão", level: 10, emoji: "⭐️", color: "#ffd700" }; 
}

function renderGameTeams() {
    const container = document.getElementById('game-teams-container');
    container.innerHTML = '';
    const teamsToRender = gameState.teams.filter(t => gameState.currentTurnTeams.includes(t.id));

    if (teamsToRender.length === 0) {
        container.innerHTML = `<div class="empty-state">Nenhuma equipe ativa na tela.<br>Clique em <b>"Configurar próximo turno"</b> para puxar as equipes para a ação.</div>`;
        return;
    }

    teamsToRender.forEach(team => {
        const teamColor = TEAM_COLORS[gameState.teams.findIndex(t => t.id === team.id) % TEAM_COLORS.length];
        let teamHTML = `<div class="team-card" style="border-color: ${teamColor};"><div class="team-card-header"><span style="color: ${teamColor};">🛡️ ${team.name}</span></div><div class="team-card-body">`;

        team.members.forEach(member => {
            const status = getStatusInfo(member.currentHp);
            const attrs = member.attrs || { for: 10, agi: 10, vig: 10, int: 10, per: 10, prs: 10 };
            const rank = getRankInfo(member.xp || 0);

            teamHTML += `
                <div class="character-row">
                    <div style="display: flex; flex-direction: column; flex: 1; min-width: 250px;">
                        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                            <strong style="font-size: 1.2em; ${member.currentHp <= 0 ? 'text-decoration: line-through; color: #888;' : ''}">👤 ${member.name}</strong>
                            <span class="rank-badge" style="color: ${rank.color}; border-color: ${rank.color};">${rank.emoji} ${rank.name} (Nv. ${rank.level})</span>
                        </div>
                        <div class="attr-badges">
                            <span>FOR <b>${attrs.for}</b></span><span>AGI <b>${attrs.agi}</b></span><span>VIG <b>${attrs.vig}</b></span>
                            <span>INT <b>${attrs.int}</b></span><span>PER <b>${attrs.per}</b></span><span>PRS <b>${attrs.prs}</b></span>
                        </div>
                    </div>
                    <div class="controls-group">
                        <div class="hp-controls">
                            <span class="status-badge ${status.class}">${status.text}</span>
                            <button class="btn-small" onclick="adjustHp('${team.id}', '${member.id}', -1)">-</button>
                            <input type="number" value="${member.currentHp}" onchange="setHp('${team.id}', '${member.id}', this.value)" min="0" max="100">
                            <span style="color: #aaa; font-size: 0.9em; width: 20px;">HP</span>
                            <button class="btn-small" onclick="adjustHp('${team.id}', '${member.id}', 1)">+</button>
                        </div>
                        <div class="xp-controls">
                            <span style="color: #aaa; font-size: 0.85em; margin-right: 5px;">Experiência:</span>
                            <button class="btn-small" style="background: #17a2b8;" onclick="adjustXp('${team.id}', '${member.id}', -1)">-</button>
                            <input type="number" value="${member.xp||0}" onchange="setXp('${team.id}', '${member.id}', this.value)" min="0" max="100">
                            <span style="color: #aaa; font-size: 0.9em; width: 20px;">XP</span>
                            <button class="btn-small" style="background: #17a2b8;" onclick="adjustXp('${team.id}', '${member.id}', 1)">+</button>
                        </div>
                    </div>
                </div>`;
        });
        container.innerHTML += teamHTML + `</div></div>`;
    });
}

function adjustHp(tId, mId, amt) { setHp(tId, mId, gameState.teams.find(t=>t.id===tId).members.find(m=>m.id===mId).currentHp + amt); }
function setHp(tId, mId, val) { 
    let n = parseInt(val); if(isNaN(n)) n = 0;
    gameState.teams.find(t=>t.id===tId).members.find(m=>m.id===mId).currentHp = Math.max(0, Math.min(100, n)); renderGameTeams(); 
}
function adjustXp(tId, mId, amt) { setXp(tId, mId, (gameState.teams.find(t=>t.id===tId).members.find(m=>m.id===mId).xp || 0) + amt); }
function setXp(tId, mId, val) { 
    let n = parseInt(val); if(isNaN(n)) n = 0;
    gameState.teams.find(t=>t.id===tId).members.find(m=>m.id===mId).xp = Math.max(0, Math.min(100, n)); renderGameTeams(); 
}

function advanceTime(minutes) {
    let [h, m] = gameState.time.split(':').map(Number);
    m += minutes; h += Math.floor(m / 60); m = m % 60; h = h % 24;
    gameState.time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    if(Math.random() < 0.15) {
        const cls = ["Limpo", "Nublado", "Garoa", "Chuva forte", "Tempestade", "Nevoeiro"];
        let idx = cls.indexOf(gameState.weather);
        if(idx !== -1) { idx += (Math.random() > 0.5 ? 1 : -1); gameState.weather = cls[Math.max(0, Math.min(cls.length-1, idx))]; }
    }
    updateBackground(gameState.time);
}

function openTurnModal() {
    const modal = document.getElementById('modal-turn');
    const container = document.getElementById('modal-team-checkboxes');
    container.innerHTML = '';

    if (gameState.pendingTeamIds.length === 0 && gameState.teams.length > 0) {
        alert("Todas as equipes já agiram. A rodada avançará!");
        gameState.round++; gameState.pendingTeamIds = gameState.teams.map(t => t.id); updateGameHeader();
    }

    gameState.teams.forEach(team => {
        const hasActed = !gameState.pendingTeamIds.includes(team.id);
        const colorStyle = hasActed ? "color: #888;" : "color: #fff;";
        const tag = hasActed ? `<span style="color: #dc3545; font-size: 0.85em; margin-left: 10px;">(Já agiu nesta rodada)</span>` : "";
        container.innerHTML += `<label style="${colorStyle}"><input type="checkbox" class="team-turn-check" value="${team.id}">🛡️ ${team.name} ${tag}</label>`;
    });
    modal.style.display = 'flex';
}

function closeTurnModal() { document.getElementById('modal-turn').style.display = 'none'; }
function proceedToLogEntry() {
    const cbs = document.querySelectorAll('.team-turn-check:checked');
    if (cbs.length === 0) return alert("Selecione pelo menos uma equipe!");
    tempSelectedTeams = Array.from(cbs).map(cb => cb.value);
    closeTurnModal(); document.getElementById('turn-log-text').value = ''; document.getElementById('modal-log-entry').style.display = 'flex';
}

function submitTurnLog(skip) {
    const logText = document.getElementById('turn-log-text').value.trim();
    if (!skip && logText === "") return alert("Erro: O registro não pode estar em branco.");
    if (!skip) {
        const teamNames = tempSelectedTeams.map(id => gameState.teams.find(t => t.id === id)?.name).join(', ');
        if(!gameState.logs) gameState.logs = [];
        gameState.logs.push({ realDate: new Date().toLocaleString('pt-BR'), gameTime: gameState.time, teamsInvolved: teamNames, description: logText });
    }
    document.getElementById('modal-log-entry').style.display = 'none';
    gameState.currentTurnTeams = [...tempSelectedTeams];
    tempSelectedTeams.forEach(tId => { gameState.pendingTeamIds = gameState.pendingTeamIds.filter(id => id !== tId); });
    tempSelectedTeams = []; advanceTime(10); updateGameHeader(); renderGameTeams();
}

function openLogViewerModal() {
    const c = document.getElementById('logs-container'); c.innerHTML = '';
    if (!gameState.logs || gameState.logs.length === 0) c.innerHTML = `<div class="empty-state">Nenhum registro encontrado.</div>`;
    else [...gameState.logs].reverse().forEach(log => {
        c.innerHTML += `<div class="log-entry"><div class="log-meta">📅 ${log.realDate} | 🕒 Jogo: ${log.gameTime} | 🛡️ Equipes: ${log.teamsInvolved}</div><div class="log-text">${log.description}</div></div>`;
    });
    document.getElementById('modal-view-logs').style.display = 'flex';
}
function closeLogViewerModal() { document.getElementById('modal-view-logs').style.display = 'none'; }
function clearLogs() { if(confirm("Limpar todo o histórico?")) { gameState.logs = []; openLogViewerModal(); } }
function downloadLogs() {
    if (!gameState.logs || gameState.logs.length === 0) return alert("Não há registros.");
    let txt = "DIÁRIO DE SESSÃO - RPG POLICIAL\n===============================\n\n";
    gameState.logs.forEach(log => { txt += `Data: ${log.realDate}\nHorário no Jogo: ${log.gameTime}\nEquipes Envolvidas: ${log.teamsInvolved}\nAcontecimento: \n${log.description}\n-------------------------------\n\n`; });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
    a.download = `Sessao_RPG_${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.txt`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

// NOVO SISTEMA DE DOWNLOAD DE ARQUIVO
function downloadSaveFile() {
    const dataStr = JSON.stringify(gameState);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0]; 
    const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-'); 
    const filename = `save_rpg_policial_${dateStr}_${timeStr}.json`;

    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// NOVO SISTEMA DE LEITURA DE ARQUIVO
function loadSaveFromFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const content = e.target.result;
        document.getElementById('import-data').value = content;
        importGame(); 
    };
    reader.readAsText(file);
}

function importGame() {
    const dataStr = document.getElementById('import-data').value.trim();
    if (!dataStr) return alert("Forneça o arquivo ou cole o código do jogo salvo antes de carregar.");
    try {
        const parsed = JSON.parse(dataStr);
        if (parsed.teams && typeof parsed.round === 'number') {
            gameState = parsed;
            if (!gameState.currentTurnTeams) gameState.currentTurnTeams = gameState.teams.map(t => t.id);
            if (!gameState.logs) gameState.logs = []; 
            if (!gameState.mapData) gameState.mapData = { bgImage: "", gridColor: "preto", tokenOpacity: "visivel" };
            if (!gameState.mapData.tokenOpacity) gameState.mapData.tokenOpacity = "visivel";

            updateBackground(gameState.time);
            document.getElementById('screen-setup').style.display = 'none';
            document.getElementById('screen-game').style.display = 'block';
            updateGameHeader(); renderGameTeams(); initTacticalGrid();
        } else alert("Código de save inválido ou incompatível.");
    } catch (e) { alert("Erro ao ler o código. Verifique se o texto ou arquivo foi colado/selecionado corretamente."); }
}

function openExportModal() { 
    document.getElementById('export-textarea').value = JSON.stringify(gameState); 
    document.getElementById('modal-export').style.display = 'flex'; 
}

function closeExportModal() { document.getElementById('modal-export').style.display = 'none'; }
function copyExport() { document.getElementById('export-textarea').select(); document.execCommand('copy'); alert("Código copiado! Dica: Se o código estiver muito grande, salve em Arquivo clicando no botão verde."); }

function pauseGame() {
    const container = document.getElementById('teams-container'); container.innerHTML = '';
    gameState.teams.forEach(team => {
        const teamDiv = document.createElement('div'); teamDiv.className = 'team-setup'; teamDiv.id = team.id;
        teamDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 1.2em;">🛡️</span><input type="text" placeholder="Nome" class="team-name" value="${team.name}" style="width: 70%; font-weight: bold; font-size: 1.1em;">
                <button class="btn-small" style="background: #dc3545;" onclick="removeElement('${team.id}')">Remover equipe</button>
            </div>
            <div class="members-container" id="members_${team.id}"></div>
            <button class="btn-small" style="margin-top: 10px; background: #28a745;" onclick="addMember('${team.id}')">👤 + Adicionar personagem</button>
        `;
        container.appendChild(teamDiv);
        team.members.forEach(member => {
            const md = document.createElement('div'); md.className = 'member-setup'; md.id = member.id;
            md.innerHTML = generateMemberHTML(member.id, member.name, member.xp||0, member.attrs || {for:10,agi:10,vig:10,int:10,per:10,prs:10});
            document.getElementById(`members_${team.id}`).appendChild(md);
        });
    });
    if (gameState.teams.length === 0) addTeam();
    document.getElementById('setup-time').value = gameState.time;
    let selOpt = document.querySelector(`#setup-weather option[value="${gameState.weather.replace(/[^a-zA-Z\s]/g, '').trim()}"]`); if(selOpt) selOpt.selected = true;
    document.getElementById('screen-game').style.display = 'none'; document.getElementById('screen-setup').style.display = 'block'; document.getElementById('btn-start').innerText = "💾 SALVAR ALTERAÇÕES E RETOMAR JOGO ▶️";
}

function openTransferModal(memberId) {
    memberToTransfer = memberId;
    const currTeam = document.getElementById(memberId).closest('.team-setup').id;
    const select = document.getElementById('transfer-team-select'); select.innerHTML = '';
    let count = 0;
    document.querySelectorAll('.team-setup').forEach(t => {
        if (t.id !== currTeam) { select.innerHTML += `<option value="${t.id}">${t.querySelector('.team-name').value || 'Equipe'}</option>`; count++; }
    });
    if (count === 0) return alert("Crie pelo menos mais uma equipe.");
    document.getElementById('modal-transfer').style.display = 'flex';
}
function closeTransferModal() { document.getElementById('modal-transfer').style.display = 'none'; memberToTransfer = null; }
function confirmTransfer() {
    const target = document.getElementById('transfer-team-select').value;
    if (!target || !memberToTransfer) return;
    const tc = document.getElementById(`members_${target}`);
    if (tc.querySelectorAll('.member-setup').length >= MAX_MEMBERS) return alert(`Limite da equipe destino.`);
    tc.appendChild(document.getElementById(memberToTransfer)); closeTransferModal();
}

window.onload = () => { 
    updateBackground(document.getElementById('setup-time').value); addTeam(); initTacticalGrid(); 
};