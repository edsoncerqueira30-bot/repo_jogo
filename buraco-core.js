/* =========================================================
   BURACO FECHADO - CORE COMPARTILHADO (PC E ANDROID)
   ========================================================= */
const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const SUIT_SYMBOLS = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };
const SUIT_COLORS = { hearts: 'red', diamonds: 'red', clubs: 'black', spades: 'black' };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const RANK_VALUES = {
    'A': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6,
    '7': 7, '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13
};

const USERS_KEY = 'buraco_usuarios_teste_v1';
const SESSION_KEY = 'buraco_sessao_ativa_v1';
const ROOMS_KEY = 'buraco_mesas_livres_v1';
const ACTIVE_ROOM_KEY = 'buraco_mesa_atual_v1';

const TURN_TIME_NORMAL = 30;   // 30s para compra e jogada/descarte
const TURN_TIME_DISCARD = 45;  // 45s se pegar lixo
const IDLE_LOGOUT_MS = 5 * 60 * 1000; // 5 minutos sem atividade -> desloga

let globalCardId = 1;
let globalMeldId = 1;

function getCardPoints(card) {
    if (card.rank === 'A') return 15;
    if (card.rank === '2') return 10;
    if (['8', '9', '10', 'J', 'Q', 'K'].includes(card.rank)) return 10;
    return 5;
}

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function createDeck() {
    const deck = [];
    for (let d = 0; d < 2; d++) {
        for (const suit of SUITS) {
            for (const rank of RANKS) {
                deck.push({
                    id: globalCardId++,
                    suit,
                    rank,
                    value: RANK_VALUES[rank],
                    isWild: rank === '2'
                });
            }
        }
    }
    return shuffle(deck);
}

/* ---------- Autenticação e Sessão ---------- */
function lerUsuarios() {
    try {
        return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
    } catch (e) {
        return [];
    }
}

function salvarUsuarios(lista) {
    localStorage.setItem(USERS_KEY, JSON.stringify(lista));
}

function normalizarTexto(txt) {
    return String(txt || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function getSessao() {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const sess = JSON.parse(raw);
        if (!sess || !sess.user || !sess.lastActivity) return null;
        if (Date.now() - sess.lastActivity > IDLE_LOGOUT_MS) {
            localStorage.removeItem(SESSION_KEY);
            return null;
        }
        return sess;
    } catch (e) {
        return null;
    }
}

function salvarSessao(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
        user,
        lastActivity: Date.now()
    }));
}

function registrarAtividade() {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    try {
        const sess = JSON.parse(raw);
        if (sess && sess.user) {
            sess.lastActivity = Date.now();
            localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
        }
    } catch (e) {}
}

function deslogarUsuario(motivo) {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(ACTIVE_ROOM_KEY);
    if (motivo) {
        sessionStorage.setItem('buraco_logout_msg', motivo);
    }
    window.location.href = 'index.html';
}

function iniciarMonitorInatividade() {
    ['click', 'keydown', 'touchstart', 'mousemove'].forEach(ev => {
        window.addEventListener(ev, registrarAtividade, { passive: true });
    });

    setInterval(() => {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return;
        try {
            const sess = JSON.parse(raw);
            if (sess && sess.user && (Date.now() - sess.lastActivity >= IDLE_LOGOUT_MS)) {
                deslogarUsuario('Você foi desconectado por ficar mais de 5 minutos sem atividade.');
            }
        } catch (e) {}
    }, 5000);
}

/* ---------- Mesas Livres (2 e 4 jogadores, Bot vs Jogador / Jogador vs Jogador) ---------- */
function getMesasPadrao() {
    return [
        {
            id: 'mesa-2-bot-1',
            nome: 'Mesa Clássica 2P (Bot)',
            capacidade: 2,
            modo: 'bot', // 'bot' | 'pvp'
            ocupados: 1,
            jogadores: ['Bot Rival'],
            status: 'Livre'
        },
        {
            id: 'mesa-2-pvp-1',
            nome: 'Duelo 2P (Jogador vs Jogador)',
            capacidade: 2,
            modo: 'pvp',
            ocupados: 1,
            jogadores: ['Aguardando 2º Jogador'],
            status: 'Livre'
        },
        {
            id: 'mesa-4-bot-1',
            nome: 'Mesa 4P (Você + Bots)',
            capacidade: 4,
            modo: 'bot',
            ocupados: 1,
            jogadores: ['Bot Norte', 'Bot Leste', 'Bot Oeste'],
            status: 'Livre'
        },
        {
            id: 'mesa-4-pvp-1',
            nome: 'Mesa Completa 4P (Jogadores)',
            capacidade: 4,
            modo: 'pvp',
            ocupados: 2,
            jogadores: ['Jogador A', 'Jogador B'],
            status: 'Livre'
        }
    ];
}

function lerMesas() {
    try {
        const raw = localStorage.getItem(ROOMS_KEY);
        if (!raw) {
            const padrao = getMesasPadrao();
            localStorage.setItem(ROOMS_KEY, JSON.stringify(padrao));
            return padrao;
        }
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : getMesasPadrao();
    } catch (e) {
        return getMesasPadrao();
    }
}

function salvarMesas(mesas) {
    localStorage.setItem(ROOMS_KEY, JSON.stringify(mesas));
}

function criarNovaMesa(nome, capacidade, modo, apelidoCriador) {
    const cap = Number(capacidade) === 4 ? 4 : 2;
    const modoLimpo = modo === 'pvp' ? 'pvp' : 'bot';
    const mesas = lerMesas();
    const nova = {
        id: 'mesa-' + Date.now(),
        nome: String(nome || '').trim() || `Mesa ${cap}P (${modoLimpo.toUpperCase()})`,
        capacidade: cap,
        modo: modoLimpo,
        ocupados: 1,
        jogadores: [apelidoCriador || 'Jogador'],
        status: 'Livre'
    };
    mesas.unshift(nova);
    salvarMesas(mesas);
    return nova;
}

function entrarNaMesa(mesaId, apelido, plataforma) {
    registrarAtividade();
    const mesas = lerMesas();
    const mesa = mesas.find(m => m.id === mesaId) || mesas[0];
    if (mesa && mesa.ocupados < mesa.capacidade && !mesa.jogadores.includes(apelido)) {
        mesa.ocupados += 1;
        mesa.jogadores.push(apelido);
        if (mesa.ocupados >= mesa.capacidade) {
            mesa.status = 'Em andamento';
        }
        salvarMesas(mesas);
    }

    localStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify({
        mesaId: mesa ? mesa.id : 'mesa-2-bot-1',
        nome: mesa ? mesa.nome : 'Mesa Rápida',
        capacidade: mesa ? mesa.capacidade : 2,
        modo: mesa ? mesa.modo : 'bot',
        apelido: apelido || 'Jogador',
        plataforma: plataforma || 'pc',
        entrouEm: Date.now()
    }));

    window.location.href = plataforma === 'android' ? 'jogo-android.html' : 'jogo-pc.html';
}

function lerMesaAtiva() {
    try {
        return JSON.parse(localStorage.getItem(ACTIVE_ROOM_KEY) || 'null');
    } catch (e) {
        return null;
    }
}

/* ---------- Regras do Buraco Fechado ---------- */
function analyzeMeld(cards) {
    if (!cards || cards.length < 3) {
        return { valid: false, reason: 'O jogo precisa de pelo menos 3 cartas seguidas do mesmo naipe.' };
    }
    const wilds = cards.filter(c => c.isWild);
    const normals = cards.filter(c => !c.isWild);

    if (normals.length > 0 && wilds.length > 1) {
        return { valid: false, reason: 'Use no máximo 1 coringa (2) por sequência.' };
    }
    if (normals.length === 0) {
        return { valid: false, reason: 'Não é permitido jogo apenas com coringas (2).' };
    }
    const targetSuit = normals[0].suit;
    if (!normals.every(c => c.suit === targetSuit)) {
        return { valid: false, reason: 'Apenas sequências do mesmo naipe são permitidas.' };
    }
    const values = normals.map(c => c.value);
    if (new Set(values).size !== values.length) {
        return { valid: false, reason: 'Não pode haver cartas repetidas de mesmo valor na sequência.' };
    }

    const trySeq = (vals) => {
        vals.sort((a, b) => a - b);
        let gaps = 0;
        for (let i = 1; i < vals.length; i++) {
            gaps += (vals[i] - vals[i - 1] - 1);
        }
        return gaps <= wilds.length;
    };

    const aceLow = trySeq([...values]);
    const aceHigh = values.includes(1) ? trySeq(values.map(v => v === 1 ? 14 : v)) : false;

    if (aceLow || aceHigh) {
        let isNaturalTwo = false;
        if (wilds.length === 1 && wilds[0].suit === targetSuit) {
            const withTwo = [...values, 2];
            if (new Set(withTwo).size === withTwo.length) {
                withTwo.sort((a, b) => a - b);
                let g = 0;
                for (let i = 1; i < withTwo.length; i++) g += (withTwo[i] - withTwo[i - 1] - 1);
                if (g === 0) isNaturalTwo = true;
            }
        }
        return { valid: true, type: 'sequence', isClean: wilds.length === 0 || isNaturalTwo };
    }

    return { valid: false, reason: 'As cartas não formam uma sequência válida do mesmo naipe.' };
}

function sortMeldCards(cards) {
    const info = analyzeMeld(cards);
    if (!info.valid) {
        return [...cards].sort((a, b) => (a.isWild ? 1 : 0) - (b.isWild ? 1 : 0));
    }
    const normals = cards.filter(c => !c.isWild).sort((a, b) => a.value - b.value);
    const wilds = cards.filter(c => c.isWild);
    if (wilds.length === 0) return normals;

    const result = [];
    for (let i = 0; i < normals.length; i++) {
        if (i > 0 && normals[i].value - normals[i - 1].value > 1 && wilds.length > 0) {
            result.push(wilds.shift());
        }
        result.push(normals[i]);
    }
    return result.concat(wilds);
}

function getCanastraStatus(meld) {
    if (meld.cards.length < 7) return null;
    const info = analyzeMeld(meld.cards);
    if (!info.valid) return null;
    return info.isClean ? 'limpa' : 'suja';
}

function countCanastras(melds) {
    let clean = 0, dirty = 0;
    for (const m of melds) {
        const s = getCanastraStatus(m);
        if (s === 'limpa') clean++;
        else if (s === 'suja') dirty++;
    }
    return { clean, dirty };
}

function findValidMeldWithDiscard(topCard, hand) {
    if (!topCard || hand.length < 2) return null;
    const n = hand.length;
    for (let i = 0; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
            const candidate = [topCard, hand[i], hand[j]];
            if (analyzeMeld(candidate).valid) return candidate;
        }
    }
    return null;
}

function findAiMeld(hand) {
    for (const suit of SUITS) {
        const suitCards = hand
            .filter(c => c.suit === suit && !c.isWild)
            .sort((a, b) => a.value - b.value);

        const unique = [];
        for (const c of suitCards) {
            if (!unique.some(u => u.value === c.value)) unique.push(c);
        }

        for (let i = 0; i <= unique.length - 3; i++) {
            if (unique[i + 1].value === unique[i].value + 1 &&
                unique[i + 2].value === unique[i].value + 2) {
                return [unique[i], unique[i + 1], unique[i + 2]];
            }
        }
    }
    return null;
}

function calculateScore(melds, hand, tookMorto, isWinner) {
    let meldPoints = 0;
    let canastraBonus = 0;
    const { clean: cleanCount, dirty: dirtyCount } = countCanastras(melds);

    for (const m of melds) {
        for (const c of m.cards) meldPoints += getCardPoints(c);
        const status = getCanastraStatus(m);
        if (status === 'limpa') canastraBonus += 200;
        else if (status === 'suja') canastraBonus += 100;
    }

    const handPenalty = hand.reduce((sum, c) => sum + getCardPoints(c), 0);
    const mortoPenalty = tookMorto ? 0 : -100;
    const winBonus = isWinner ? 100 : 0;
    const total = meldPoints + canastraBonus + winBonus + mortoPenalty - handPenalty;

    return { meldPoints, canastraBonus, cleanCount, dirtyCount, handPenalty, mortoPenalty, winBonus, total };
}

function sortArrayBySuit(arr) {
    const suitOrder = { hearts: 0, spades: 1, diamonds: 2, clubs: 3 };
    arr.sort((a, b) => {
        if (suitOrder[a.suit] !== suitOrder[b.suit]) return suitOrder[a.suit] - suitOrder[b.suit];
        return a.value - b.value;
    });
}

function createCardHTML(card, extraClass = '', onClickAttr = '') {
    const colorClass = SUIT_COLORS[card.suit];
    const symbol = SUIT_SYMBOLS[card.suit];
    const wild = card.isWild ? `<span class="wild-badge">C</span>` : '';
    return `
        <div class="playing-card ${colorClass} ${extraClass}" ${onClickAttr}>
            ${wild}
            <div class="card-corner">
                <span class="card-rank">${card.rank}</span>
                <span class="card-suit-sm">${symbol}</span>
            </div>
            <div class="card-center">${symbol}</div>
            <div class="card-corner bottom">
                <span class="card-rank">${card.rank}</span>
                <span class="card-suit-sm">${symbol}</span>
            </div>
        </div>
    `;
}
