// ==========================================
// TURNIEJ DARTA - APLIKACJA
// Wersja z Supabase, rejestracją online i obsługą wielu turniejów.
// Zachowuje dotychczasowe grupy, tabele, wyniki i drabinkę Playoff.
// ==========================================

// ==========================================
// SUPABASE - POŁĄCZENIE Z BAZĄ TURNIEJU
// ==========================================

let supabaseClient = null;

async function initializeSupabase() {
    try {
        const config = window.TURNIEJ_CONFIG;

        if (!config?.supabase?.url || !config?.supabase?.key) {
            throw new Error('Brak konfiguracji Supabase.');
        }

        if (!window.supabase?.createClient) {
            throw new Error('Biblioteka Supabase nie została załadowana.');
        }

        supabaseClient = window.supabase.createClient(
            config.supabase.url,
            config.supabase.key,
            {
                auth: {
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true
                }
            }
        );

        window.TURNIEJ_CONFIG.databaseConnected = true;
        console.log('SUPABASE: Klient został poprawnie zainicjalizowany.');
        return true;
    } catch (error) {
        if (window.TURNIEJ_CONFIG) window.TURNIEJ_CONFIG.databaseConnected = false;
        console.error('SUPABASE - Błąd inicjalizacji:', error.message);
        return false;
    }
}

const supabaseReady = initializeSupabase();


// ==========================================
// NAWIGACJA I DOSTĘP DO PANELI
// ==========================================

function openPanel(panelId) {
    document.querySelectorAll('.role-panel').forEach(panel => panel.classList.add('hidden'));

    const target = document.getElementById(panelId);
    if (target && panelId !== 'homePanel') target.classList.remove('hidden');

    const home = document.querySelector('.welcome-panel');
    if (home) home.classList.toggle('hidden', panelId !== 'homePanel');

    if (panelId === 'registrationPanel') loadPublicTournaments();
}

function requestRefereeAccess() {
    openPanel('refereePanel');
    checkRefereeSession();
}


// ==========================================
// STAN TURNIEJU
// ==========================================

let players = [];
let currentGroups = [];
let bracketRounds = [];
let playoffConfig = {};

// Stan obsługi wielu turniejów.
let selectedTournamentId = null;
let selectedTournamentName = '';
let availableTournaments = [];


// ==========================================
// GRUPY I LOSOWANIE
// ==========================================

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
}

function groupLegTarget() {
    return Math.max(1, Number(document.getElementById('groupLegs').value) || 1);
}

function generateGroups() {
    if (!selectedTournamentId) {
        alert('Najpierw wybierz turniej przyciskiem „Zarządzaj”.');
        return;
    }

    if (!players.length) {
        alert('Najpierw poczekaj na zatwierdzenie zgłoszeń zawodników.');
        return;
    }

    const count = Number(document.getElementById('groups').value);
    const advance = Number(document.getElementById('advance').value);
    const boards = Number(document.getElementById('boards').value);

    if (!Number.isInteger(count) || count < 1 || count > 26) {
        alert('Liczba grup musi być od 1 do 26.');
        return;
    }

    if (!Number.isInteger(advance) || advance < 1 || advance * count > players.length) {
        alert('Sprawdź liczbę awansujących: nie może być większa niż liczba zawodników w grupach.');
        return;
    }

    if (!validLegSettings()) {
        alert('Ustaw wszystkie progi legów na liczby całkowite większe od zera.');
        return;
    }

    const pool = [...players];
    shuffle(pool);

    currentGroups = Array.from({ length: count }, () => ({ players: [], matches: [] }));
    pool.forEach((p, i) => currentGroups[i % count].players.push(p));

    if (advance > Math.min(...currentGroups.map(g => g.players.length))) {
        alert('Liczba awansujących z grupy jest większa niż liczba zawodników w najmniejszej grupie. Zmniejsz awans lub liczbę grup.');
        currentGroups = [];
        return;
    }

    currentGroups.forEach(g => {
        for (let a = 0; a < g.players.length; a++) {
            for (let b = a + 1; b < g.players.length; b++) {
                g.matches.push({ a: g.players[a], b: g.players[b], sa: '', sb: '' });
            }
        }
    });

    renderGroups();
    renderQualifierChoices(advance, false);

    document.getElementById('stats').innerHTML =
        `Zawodników: <b>${players.length}</b> | Grup: <b>${count}</b> | Awans: <b>${advance} / grupę</b> | Tarcze: <b>${boards}</b> | Mecz grupowy: do <b>${groupLegTarget()}</b> legów`;

    document.getElementById('playoffContainer').innerHTML = '';
    document.getElementById('qualifierPanel').classList.remove('hidden');
}

function groupStandings(group) {
    const target = groupLegTarget();
    const rows = group.players.map(p => ({
        p, played: 0, wins: 0, losses: 0, legsFor: 0, legsAgainst: 0, points: 0
    }));
    const map = new Map(rows.map(r => [r.p, r]));

    group.matches.forEach(m => {
        if (m.sa === '' || m.sb === '') return;
        const a = Number(m.sa), b = Number(m.sb);

        if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 ||
            a > target || b > target || a === b || Math.max(a, b) !== target) return;

        const ra = map.get(m.a), rb = map.get(m.b);
        ra.played++; rb.played++;
        ra.legsFor += a; ra.legsAgainst += b;
        rb.legsFor += b; rb.legsAgainst += a;

        if (a > b) { ra.wins++; ra.points += 3; rb.losses++; }
        else { rb.wins++; rb.points += 3; ra.losses++; }
    });

    return rows.sort((a, b) =>
        b.points - a.points ||
        (b.legsFor - b.legsAgainst) - (a.legsFor - a.legsAgainst) ||
        b.legsFor - a.legsFor ||
        a.p.localeCompare(b.p, 'pl')
    );
}

function renderGroups(openGroups = []) {
    const container = document.getElementById('groupsContainer');
    let html = '';

    currentGroups.forEach((g, idx) => {
        const letter = groupLetter(idx);
        const table = groupStandings(g);

        html += `<section class="grupa">
            <button class="group-toggle" onclick="toggleGroup(${idx})">
                <span>Grupa ${letter}</span>
                <span id="groupArrow${idx}">${openGroups.includes(idx) ? '▲ Ukryj mecze' : '▼ Pokaż mecze'}</span>
            </button>
            <div class="group-content ${openGroups.includes(idx) ? '' : 'hidden'}" id="groupContent${idx}" data-group="${idx}">
                <h4>Tabela</h4>
                <table class="group-table">
                    <thead><tr><th>#</th><th>Zawodnik</th><th>M</th><th>W</th><th>Pts</th><th>Leg +/−</th></tr></thead>
                    <tbody>
                        ${table.map((r, n) => `<tr>
                            <td>${n + 1}</td><td>${escapeHtml(r.p)}</td><td>${r.played}</td>
                            <td>${r.wins}</td><td>${r.points}</td><td>${r.legsFor}/${r.legsAgainst}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
                <h4>Mecze (do ${groupLegTarget()} legów)</h4>
                <div class="group-matches">${g.matches.map((m, mi) => groupMatchHTML(idx, mi, m)).join('')}</div>
            </div>
        </section>`;
    });

    container.innerHTML = html;
}

function groupMatchHTML(gi, mi, m) {
    const target = groupLegTarget();
    const complete = isGroupMatchComplete(m, target);
    const winner = complete ? (Number(m.sa) > Number(m.sb) ? m.a : m.b) : '';

    return `<div class="group-match">
        <div class="match-name">${escapeHtml(m.a)} <b>vs</b> ${escapeHtml(m.b)}</div>
        <div class="score-fields">
            <input type="number" min="0" max="${target}" value="${escapeAttr(m.sa)}" onchange="setGroupScore(${gi},${mi},'sa',this.value)" aria-label="Legi ${escapeAttr(m.a)}" data-score-input="group-${gi}-${mi}-sa">
            <span class="score-sep">:</span>
            <input type="number" min="0" max="${target}" value="${escapeAttr(m.sb)}" onchange="setGroupScore(${gi},${mi},'sb',this.value)" aria-label="Legi ${escapeAttr(m.b)}" data-score-input="group-${gi}-${mi}-sb">
        </div>
        <div class="match-status">${winner ? `Wygrana: ${escapeHtml(winner)}` : 'Nie rozegrano / wynik niekompletny'}</div>
    </div>`;
}

function isGroupMatchComplete(m, target) {
    if (m.sa === '' || m.sb === '') return false;
    const a = Number(m.sa), b = Number(m.sb);
    return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 &&
        a <= target && b <= target && a !== b && Math.max(a, b) === target;
}

function setGroupScore(gi, mi, key, value) {
    const target = groupLegTarget();
    const num = value === '' ? '' : Number(value);

    if (num !== '' && (!Number.isInteger(num) || num < 0 || num > target)) {
        alert(`Wynik musi być od 0 do ${target}.`);
        return;
    }

    const m = currentGroups[gi]?.matches[mi];
    if (!m) return;
    m[key] = num;

    const openGroups = [...document.querySelectorAll('.group-content:not(.hidden)')]
        .map(el => Number(el.dataset.group));

    renderGroups(openGroups);
    renderQualifierChoices(Number(document.getElementById('advance').value) || 1, true);

    const input = document.querySelector(`[data-score-input="group-${gi}-${mi}-${key}"]`);
    if (input) { input.focus(); input.select(); }
}

function toggleGroup(i) {
    const el = document.getElementById(`groupContent${i}`);
    el.classList.toggle('hidden');
    document.getElementById(`groupArrow${i}`).textContent =
        el.classList.contains('hidden') ? '▼ Pokaż mecze' : '▲ Ukryj mecze';
}

function renderQualifierChoices(advance, preserve = false) {
    const previous = preserve
        ? [...document.querySelectorAll('.qualifier-select')].map(s => ({
            group: s.dataset.group, slot: s.dataset.slot, value: s.value
        }))
        : [];

    let html = '';
    currentGroups.forEach((g, idx) => {
        const letter = groupLetter(idx);
        const ranked = groupStandings(g);
        html += `<div class="qualifier-group"><h3>Grupa ${letter}</h3>`;

        for (let n = 0; n < advance; n++) {
            const saved = previous.find(x => x.group === String(idx) && x.slot === String(n))?.value;
            const suggested = (saved && g.players.includes(saved) ? saved : ranked[n]?.p) || g.players[0] || '';

            html += `<label>Awansujący ${n + 1}:
                <select class="qualifier-select" data-group="${idx}" data-slot="${n}">
                    ${g.players.map(p => `<option value="${escapeAttr(p)}" ${p === suggested ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                </select>
            </label>`;
        }
        html += `<p class="qualifier-note">Propozycja na podstawie tabeli – możesz ją zmienić ręcznie.</p></div>`;
    });

    document.getElementById('qualifiers').innerHTML = html;
}


// ==========================================
// DRABINKA PLAYOFF
// ==========================================

function generatePlayoff() {
    if (!selectedTournamentId) {
        alert('Najpierw wybierz turniej do zarządzania.');
        return;
    }

    const selections = [...document.querySelectorAll('.qualifier-select')].map(s => s.value);
    if (!selections.length) { alert('Nie wybrano awansujących.'); return; }
    if (new Set(selections).size !== selections.length) {
        alert('Ten sam zawodnik wybrany więcej niż raz.');
        return;
    }

    const selectedSize = Number(document.getElementById('bracketFormat').value);
    const capacity = selectedSize * 2;

    if (selections.length > capacity) {
        alert(`Wybrano ${selections.length} zawodników, ale format ${stageLabel(selectedSize)} pomieści maksymalnie ${capacity}. Wybierz większą drabinkę.`);
        return;
    }

    const entrants = [...selections];
    shuffle(entrants);
    const padded = [...entrants];
    while (padded.length < capacity) padded.push(null);

    bracketRounds = [];
    const first = [];

    for (let i = 0; i < capacity / 2; i++) {
        first.push({
            p1: padded[i] || null, p2: padded[capacity - 1 - i] || null,
            s1: '', s2: '', winner: null
        });
    }
    bracketRounds.push(first);

    while (bracketRounds.at(-1).length > 1) {
        const prev = bracketRounds.at(-1);
        bracketRounds.push(Array.from({ length: prev.length / 2 }, () => ({
            p1: null, p2: null, s1: '', s2: '', winner: null
        })));
    }

    playoffConfig = {
        legs: {
            64: Number(document.getElementById('legs64').value),
            32: Number(document.getElementById('legs32').value),
            16: Number(document.getElementById('legs16').value),
            8: Number(document.getElementById('legs8').value),
            4: Number(document.getElementById('legs4').value),
            2: Number(document.getElementById('legs2').value),
            1: Number(document.getElementById('legs1').value)
        }
    };

    updateBracket();
    document.getElementById('playoffContainer').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateBracket() {
    for (let r = 0; r < bracketRounds.length; r++) {
        bracketRounds[r].forEach(m => {
            if (m._lastP1 !== undefined && (m._lastP1 !== m.p1 || m._lastP2 !== m.p2)) {
                m.s1 = ''; m.s2 = '';
            }
            m._lastP1 = m.p1; m._lastP2 = m.p2; m.winner = null;

            const legs = roundLegs(r, bracketRounds.length);
            if (m.p1 && !m.p2) m.winner = m.p1;
            else if (m.p2 && !m.p1) m.winner = m.p2;
            else if (m.p1 && m.p2 && m.s1 !== '' && m.s2 !== '' &&
                Number(m.s1) !== Number(m.s2) && Math.max(Number(m.s1), Number(m.s2)) === legs) {
                m.winner = Number(m.s1) > Number(m.s2) ? m.p1 : m.p2;
            }
        });

        if (r < bracketRounds.length - 1) {
            const next = bracketRounds[r + 1];
            bracketRounds[r].forEach((m, i) => {
                const target = next[Math.floor(i / 2)];
                if (i % 2 === 0) target.p1 = m.winner;
                else target.p2 = m.winner;
            });
        }
    }

    let html = `<div class="panel playoff">
        <h2>🏆 Drabinka Playoff</h2>
        <p class="info">Wpisuj wynik w legach. Mecz kończy się, gdy zawodnik osiągnie ustawiony limit legów. Zwycięzca przechodzi automatycznie dalej.</p>
        <div class="bracket">`;

    bracketRounds.forEach((round, r) => {
        html += `<div class="round"><h3>${roundNameFor(r, bracketRounds.length)} (do ${roundLegs(r, bracketRounds.length)})</h3>`;
        round.forEach((m, i) => {
            html += `<div class="match">
                <div class="match-label">Mecz ${i + 1}</div>
                ${playerRow(m.p1, m.s1, 's1', r, i)}
                ${playerRow(m.p2, m.s2, 's2', r, i)}
                ${m.winner ? `<div class="info winner">➡ Awans: ${escapeHtml(m.winner)}</div>` : ''}
            </div>`;
        });
        html += '</div>';
    });

    html += '</div></div>';
    const champ = bracketRounds.at(-1)?.[0]?.winner;
    if (champ) html += `<div class="champion">🥇 Zwycięzca turnieju: ${escapeHtml(champ)}</div>`;
    document.getElementById('playoffContainer').innerHTML = html;
}

function playerRow(player, score, key, r, i) {
    if (!player) return `<div class="player-row loser"><span>— wolny los —</span></div>`;
    const target = roundLegs(r, bracketRounds.length);
    const match = bracketRounds[r][i];

    return `<div class="player-row ${match.winner === player ? 'winner' : ''}">
        <span>${escapeHtml(player)}</span>
        <input type="number" min="0" max="${target}" step="1" value="${escapeAttr(score)}"
            aria-label="Legi ${escapeAttr(player)}" onchange="setScore(${r},${i},'${key}',this.value)">
    </div>`;
}

function setScore(r, i, key, value) {
    const max = roundLegs(r, bracketRounds.length);
    const n = value === '' ? '' : Number(value);
    if (n !== '' && (!Number.isInteger(n) || n < 0 || n > max)) {
        alert(`Wynik musi być od 0 do ${max} legów.`);
        return;
    }
    bracketRounds[r][i][key] = n;
    updateBracket();
}

function roundLegs(r, total) {
    const matches = bracketRounds[r]?.length || 1;
    const key = matches >= 64 ? '64' : matches >= 32 ? '32' : matches >= 16 ? '16' :
        matches >= 8 ? '8' : matches >= 4 ? '4' : matches >= 2 ? '2' : '1';
    const id = { 64: 'legs64', 32: 'legs32', 16: 'legs16', 8: 'legs8', 4: 'legs4', 2: 'legs2', 1: 'legs1' }[key];
    return playoffConfig.legs?.[key] || Number(document.getElementById(id).value) || 1;
}

function roundNameFor(r, total) {
    const matchCount = bracketRounds[r]?.length || 1;
    const labels = {
        64: '1/64 finału', 32: '1/32 finału', 16: '1/16 finału',
        8: '1/8 finału', 4: 'Ćwierćfinały', 2: 'Półfinały', 1: 'Finał'
    };
    return labels[matchCount] || `Runda ${r + 1}`;
}

function stageLabel(size) {
    const labels = {
        1: 'Finał (2 miejsca)', 2: 'Półfinał (4 miejsca)', 4: 'Ćwierćfinał (8 miejsc)',
        8: '1/8 finału (16 miejsc)', 16: '1/16 finału (32 miejsca)',
        32: '1/32 finału (64 miejsca)', 64: '1/64 finału (128 miejsc)'
    };
    return labels[size] || `Drabinka (${size * 2} miejsc)`;
}


// ==========================================
// FUNKCJE POMOCNICZE
// ==========================================

function groupLetter(i) { return String.fromCharCode(65 + i); }

function validLegSettings() {
    return ['groupLegs', 'legs64', 'legs32', 'legs16', 'legs8', 'legs4', 'legs2', 'legs1']
        .every(id => Number.isInteger(Number(document.getElementById(id).value)) &&
            Number(document.getElementById(id).value) >= 1);
}

function escapeHtml(v) {
    return String(v).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function escapeAttr(v) { return escapeHtml(v); }


// ==========================================
// REJESTRACJA ZAWODNIKÓW - SUPABASE
// ==========================================

// Zachowujemy ID istniejącego turnieju testowego; jest chroniony przed usunięciem.
const TOURNAMENT_ID = 'c3f74d02-4953-43d0-ad9d-345a0b61ee64';

async function loadPublicTournaments() {
    const select = document.getElementById('registrationTournament');
    if (!select) return;

    select.innerHTML = '<option value="">Ładowanie turniejów...</option>';

    const connected = await supabaseReady;
    if (!connected || !supabaseClient) {
        select.innerHTML = '<option value="">Brak połączenia z bazą</option>';
        return;
    }

    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('tournaments')
        .select('id, name, status, registration_open, registration_start, registration_deadline, tournament_date, max_players')
        .eq('status', 'registration')
        .eq('registration_open', true)
        .or(`registration_start.is.null,registration_start.lte.${now}`)
        .or(`registration_deadline.is.null,registration_deadline.gte.${now}`)
        .order('tournament_date', { ascending: true });

    if (error) {
        console.error('Pobieranie turniejów do zapisów:', error);
        select.innerHTML = '<option value="">Nie udało się pobrać turniejów</option>';
        return;
    }

    if (!data?.length) {
        select.innerHTML = '<option value="">Brak otwartych zapisów</option>';
        return;
    }

    select.innerHTML = '<option value="">-- Wybierz turniej --</option>';

    data.forEach(t => {
        const option = document.createElement('option');
        option.value = t.id;
        const date = t.tournament_date
            ? new Date(t.tournament_date).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })
            : 'Termin nieustalony';
        option.textContent = `${t.name} – ${date}`;
        select.appendChild(option);
    });
}

document.getElementById('registrationForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const feedback = document.getElementById('registrationFeedback');
    const submitButton = form.querySelector('button[type="submit"]');
    const f = new FormData(form);

    const tournamentId = String(f.get('tournamentId') || '').trim();
    const first = String(f.get('firstName') || '').trim();
    const last = String(f.get('lastName') || '').trim();
    const cls = String(f.get('className') || '').trim();
    const nick = String(f.get('nickname') || '').trim();

    if (!feedback) return;
    if (!tournamentId) { feedback.textContent = 'Wybierz turniej, do którego chcesz się zapisać.'; return; }
    if (!first || !last || !cls) { feedback.textContent = 'Uzupełnij imię, nazwisko i klasę.'; return; }

    try {
        if (submitButton) submitButton.disabled = true;
        feedback.textContent = 'Wysyłanie zgłoszenia...';

        const connected = await supabaseReady;
        if (!connected || !supabaseClient) throw new Error('Brak połączenia z bazą danych. Spróbuj ponownie.');

        // Sprawdzenie aktualnego statusu i terminu zapisów przed wywołaniem RPC.
        const { data: tournament, error: tournamentError } = await supabaseClient
            .from('tournaments')
            .select('id, name, status, registration_open, registration_start, registration_deadline')
            .eq('id', tournamentId)
            .maybeSingle();

        if (tournamentError) throw tournamentError;

        const currentTime = Date.now();
        if (!tournament || tournament.status !== 'registration' || !tournament.registration_open ||
            (tournament.registration_start && new Date(tournament.registration_start).getTime() > currentTime) ||
            (tournament.registration_deadline && new Date(tournament.registration_deadline).getTime() < currentTime)) {
            throw new Error('Zapisy do wybranego turnieju są już niedostępne. Odśwież listę turniejów.');
        }

        const { data, error } = await supabaseClient.rpc('submit_registration', {
            p_tournament_id: tournamentId,
            p_first_name: first,
            p_last_name: last,
            p_class_name: cls,
            p_nickname: nick || null
        });

        if (error) throw error;
        if (!data?.success) throw new Error(data?.message || 'Nie udało się zapisać zgłoszenia.');

        form.reset();
        await loadPublicTournaments();
        feedback.textContent = data.message ||
            `Zgłoszenie do turnieju „${tournament.name}” zostało przyjęte i oczekuje na zatwierdzenie sędziego.`;
    } catch (error) {
        console.error('Błąd rejestracji:', error);
        feedback.textContent = error.message || 'Wystąpił błąd podczas wysyłania zgłoszenia.';
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});


// ==========================================
// PANEL SĘDZIEGO - SUPABASE AUTH
// ==========================================

function showRefereeLogin(message = '') {
    document.getElementById('refereeLogin')?.classList.remove('hidden');
    document.getElementById('refereeAdminContent')?.classList.add('hidden');
    const feedback = document.getElementById('refereeLoginFeedback');
    if (feedback) feedback.textContent = message;
}

function showRefereeAdmin() {
    document.getElementById('refereeLogin')?.classList.add('hidden');
    document.getElementById('refereeAdminContent')?.classList.remove('hidden');
}

async function checkRefereeSession() {
    const connected = await supabaseReady;
    if (!connected || !supabaseClient) {
        showRefereeLogin('Brak połączenia z Supabase.');
        return;
    }

    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !sessionData.session) {
        showRefereeLogin();
        return;
    }
    await verifyRefereePermission();
}

async function verifyRefereePermission() {
    const { data, error } = await supabaseClient.rpc('is_admin');

    if (error || data !== true) {
        await supabaseClient.auth.signOut();
        showRefereeLogin('To konto nie ma uprawnień sędziego.');
        return false;
    }

    showRefereeAdmin();
    await loadTournaments();
    await loadApprovedPlayers();
    await loadRegistrationRequests();
    return true;
}

document.getElementById('refereeLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const feedback = document.getElementById('refereeLoginFeedback');
    const button = form.querySelector('button[type="submit"]');
    const email = String(form.elements.email.value).trim();
    const password = form.elements.password.value;

    try {
        if (button) button.disabled = true;
        if (feedback) feedback.textContent = 'Logowanie...';

        const connected = await supabaseReady;
        if (!connected || !supabaseClient) throw new Error('Brak połączenia z Supabase.');

        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const authorized = await verifyRefereePermission();
        if (authorized && feedback) feedback.textContent = '';
    } catch (error) {
        console.error('Logowanie sędziego:', error);
        if (feedback) feedback.textContent = error.message || 'Błąd logowania.';
    } finally {
        if (button) button.disabled = false;
    }
});

async function refereeLogout() {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();

    if (error) { alert('Nie udało się wylogować: ' + error.message); return; }

    players = [];
    currentGroups = [];
    bracketRounds = [];
    selectedTournamentId = null;
    selectedTournamentName = '';
    showRefereeLogin('Wylogowano z panelu sędziego.');

    const info = document.getElementById('selectedTournamentInfo');
    if (info) info.textContent = 'Nie wybrano turnieju do zarządzania.';
}


// ==========================================
// ZGŁOSZENIA I ZATWIERDZENI ZAWODNICY
// ==========================================

async function loadRegistrationRequests() {
    const container = document.getElementById('registrationAdminList');
    if (!container) return;

    if (!selectedTournamentId) {
        container.innerHTML = '<p>Najpierw wybierz turniej przyciskiem „Zarządzaj”.</p>';
        return;
    }

    container.textContent = 'Ładowanie zgłoszeń...';

    const { data, error } = await supabaseClient
        .from('registrations')
        .select(`
            id, status, submitted_at,
            player:players (id, first_name, last_name, class_name, nickname)
        `)
        .eq('tournament_id', selectedTournamentId)
        .eq('status', 'pending')
        .order('submitted_at', { ascending: true });

    if (error) {
        console.error('Pobieranie zgłoszeń:', error);
        container.textContent = 'Nie udało się pobrać zgłoszeń: ' + error.message;
        return;
    }

    if (!data?.length) {
        container.innerHTML = '<p>Brak zgłoszeń oczekujących na zatwierdzenie.</p>';
        return;
    }

    container.innerHTML = data.map(reg => {
        const p = reg.player;
        if (!p) return '';
        const fullName = `${p.first_name} ${p.last_name}`;

        return `<div class="notice">
            <strong>${escapeHtml(fullName)}</strong>
            <p>Klasa: ${escapeHtml(p.class_name || '')}</p>
            <p>Nick: ${escapeHtml(p.nickname || 'Nie podano')}</p>
            <p>Status: Oczekuje na zatwierdzenie</p>
            <button onclick="approveRegistration('${escapeAttr(reg.id)}')">✔ Zatwierdź</button>
            <button class="secondary" onclick="rejectRegistration('${escapeAttr(reg.id)}')">✖ Odrzuć</button>
        </div>`;
    }).join('');
}

async function approveRegistration(id) {
    if (!confirm('Czy zatwierdzić zgłoszenie zawodnika?')) return;

    const { error } = await supabaseClient
        .from('registrations')
        .update({ status: 'approved', reviewed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('tournament_id', selectedTournamentId)
        .eq('status', 'pending');

    if (error) {
        alert('Nie udało się zatwierdzić zgłoszenia: ' + error.message);
        return;
    }

    await loadApprovedPlayers();
    await loadRegistrationRequests();
    alert('Zawodnik został zatwierdzony.');
}

async function rejectRegistration(id) {
    if (!confirm('Czy na pewno odrzucić zgłoszenie?')) return;

    const { error } = await supabaseClient
        .from('registrations')
        .update({ status: 'rejected', reviewed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('tournament_id', selectedTournamentId)
        .eq('status', 'pending');

    if (error) {
        alert('Nie udało się odrzucić zgłoszenia: ' + error.message);
        return;
    }

    await loadRegistrationRequests();
    alert('Zgłoszenie zostało odrzucone.');
}

async function loadApprovedPlayers() {
    if (!supabaseClient || !selectedTournamentId) {
        players = [];
        return;
    }

    const { data, error } = await supabaseClient
        .from('registrations')
        .select('player:players (first_name, last_name)')
        .eq('tournament_id', selectedTournamentId)
        .eq('status', 'approved');

    if (error) {
        console.error('Pobieranie zatwierdzonych zawodników:', error);
        alert('Nie udało się pobrać zatwierdzonych zawodników: ' + error.message);
        return;
    }

    players = (data || [])
        .filter(row => row.player)
        .map(row => `${row.player.first_name} ${row.player.last_name}`);

    const status = document.getElementById('fileStatus');
    if (status) {
        status.textContent = `Turniej: ${selectedTournamentName} | Zatwierdzeni zawodnicy: ${players.length}`;
    }
}


// ==========================================
// ZARZĄDZANIE TURNIEJAMI
// ==========================================

function showCreateTournamentForm() {
    document.getElementById('createTournamentFormContainer')?.classList.remove('hidden');
}

function hideCreateTournamentForm() {
    document.getElementById('createTournamentFormContainer')?.classList.add('hidden');
}

async function manageTournament(id) {
    const tournament = availableTournaments.find(t => t.id === id);
    if (!tournament) { alert('Nie znaleziono wybranego turnieju.'); return; }

    selectedTournamentId = tournament.id;
    selectedTournamentName = tournament.name;

    // Resetujemy dane widoczne w przeglądarce przy zmianie turnieju,
    // aby nie pomieszać zawodników ani wyników dwóch różnych turniejów.
    players = [];
    currentGroups = [];
    bracketRounds = [];
    playoffConfig = {};

    document.getElementById('groupsContainer').innerHTML = '';
    document.getElementById('playoffContainer').innerHTML = '';
    document.getElementById('qualifiers').innerHTML = '';
    document.getElementById('qualifierPanel').classList.add('hidden');
    document.getElementById('stats').textContent = '';

    const info = document.getElementById('selectedTournamentInfo');
    if (info) {
        info.innerHTML = `<strong>Aktualnie zarządzany turniej:</strong>
            <p>${escapeHtml(selectedTournamentName)}</p>
            <p class="info">ID: ${escapeHtml(selectedTournamentId)}</p>`;
    }

    await loadApprovedPlayers();
    await loadRegistrationRequests();
    await loadTournaments();
}

async function deleteTournament(id) {
    const tournament = availableTournaments.find(t => t.id === id);
    if (!tournament) { alert('Nie znaleziono turnieju.'); return; }

    if (id === TOURNAMENT_ID) {
        alert('Turniej testowy jest chroniony przed usunięciem.');
        return;
    }

    const confirmed = confirm(
        `Czy na pewno usunąć turniej „${tournament.name}”?\\n\\n` +
        'Usunięte zostaną również powiązane zgłoszenia, grupy, mecze i zapisany stan turnieju.\\n\\n' +
        'Tej operacji nie można cofnąć.'
    );
    if (!confirmed) return;

    try {
        const { error } = await supabaseClient
            .from('tournaments')
            .delete()
            .eq('id', id);

        if (error) throw error;

        if (selectedTournamentId === id) {
            selectedTournamentId = null;
            selectedTournamentName = '';
            players = [];
            currentGroups = [];
            bracketRounds = [];
            playoffConfig = {};

            document.getElementById('groupsContainer').innerHTML = '';
            document.getElementById('playoffContainer').innerHTML = '';
            document.getElementById('qualifiers').innerHTML = '';
            document.getElementById('qualifierPanel').classList.add('hidden');
            document.getElementById('stats').textContent = '';

            const info = document.getElementById('selectedTournamentInfo');
            if (info) info.textContent = 'Nie wybrano turnieju do zarządzania.';
        }

        await loadTournaments();

        if (selectedTournamentId) {
            await loadApprovedPlayers();
            await loadRegistrationRequests();
        } else {
            document.getElementById('registrationAdminList').innerHTML =
                '<p>Wybierz turniej przyciskiem „Zarządzaj”.</p>';
        }

        alert('Turniej został usunięty.');
    } catch (error) {
        console.error('Usuwanie turnieju:', error);
        alert('Nie udało się usunąć turnieju: ' + error.message);
    }
}

async function loadTournaments() {
    const container = document.getElementById('tournamentsList');
    if (!container || !supabaseClient) return;

    container.textContent = 'Ładowanie turniejów...';

    const { data, error } = await supabaseClient
        .from('tournaments')
        .select('id, name, status, max_players, registration_open, registration_start, registration_deadline, tournament_date')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Pobieranie turniejów:', error);
        container.textContent = 'Błąd pobierania turniejów: ' + error.message;
        return;
    }

    availableTournaments = data || [];

    if (!availableTournaments.length) {
        selectedTournamentId = null;
        selectedTournamentName = '';
        container.innerHTML = '<p>Nie utworzono jeszcze żadnego turnieju.</p>';
        const info = document.getElementById('selectedTournamentInfo');
        if (info) info.textContent = 'Nie wybrano turnieju do zarządzania.';
        return;
    }

    let selected = availableTournaments.find(t => t.id === selectedTournamentId);
    if (!selected) {
        selected = availableTournaments.find(t => t.id === TOURNAMENT_ID) || availableTournaments[0];
        selectedTournamentId = selected.id;
        selectedTournamentName = selected.name;
    } else {
        selectedTournamentName = selected.name;
    }

    const formatDate = value => value
        ? new Date(value).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })
        : 'Nie ustawiono';

    const statusNames = { registration: 'Zapisy', active: 'W trakcie', finished: 'Zakończony' };

    container.innerHTML = availableTournaments.map(t => `
        <div class="notice">
            <h3>${escapeHtml(t.name)}</h3>
            <p>Status: ${escapeHtml(statusNames[t.status] || t.status)}</p>
            <p>Rozpoczęcie zapisów: ${formatDate(t.registration_start)}</p>
            <p>Zakończenie zapisów: ${formatDate(t.registration_deadline)}</p>
            <p>Data turnieju: ${formatDate(t.tournament_date)}</p>
            <p>Limit zawodników: ${t.max_players ?? 'Bez limitu'}</p>
            <p>Zapisy: ${t.registration_open ? 'Otwarte' : 'Zamknięte'}</p>
            <p class="info">ID: ${escapeHtml(t.id)}</p>
            <button type="button" onclick="manageTournament('${escapeAttr(t.id)}')">
                ${t.id === selectedTournamentId ? '✔ Aktualnie zarządzany' : '⚙ Zarządzaj'}
            </button>
            <button type="button" class="secondary" onclick="deleteTournament('${escapeAttr(t.id)}')">
                🗑 Usuń turniej
            </button>
        </div>
    `).join('');

    const info = document.getElementById('selectedTournamentInfo');
    if (info && selected) {
        info.innerHTML = `<strong>Aktualnie zarządzany turniej:</strong>
            <p>${escapeHtml(selected.name)}</p>
            <p class="info">ID: ${escapeHtml(selected.id)}</p>`;
    }
}


// ==========================================
// TWORZENIE TURNIEJU
// ==========================================

document.getElementById('createTournamentForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const feedback = document.getElementById('createTournamentFeedback');
    const button = form.querySelector('button[type="submit"]');
    const f = new FormData(form);

    const name = String(f.get('name') || '').trim();
    const start = String(f.get('registration_start') || '');
    const deadline = String(f.get('registration_deadline') || '');
    const tournamentDate = String(f.get('tournament_date') || '');
    const maxPlayersValue = String(f.get('max_players') || '');

    if (!name || !start || !deadline || !tournamentDate) {
        feedback.textContent = 'Uzupełnij wszystkie wymagane pola.';
        return;
    }

    const startDate = new Date(start);
    const deadlineDate = new Date(deadline);
    const tournamentDateValue = new Date(tournamentDate);

    if ([startDate, deadlineDate, tournamentDateValue].some(d => Number.isNaN(d.getTime()))) {
        feedback.textContent = 'Podano nieprawidłową datę.';
        return;
    }
    if (deadlineDate <= startDate) {
        feedback.textContent = 'Zakończenie zapisów musi być późniejsze niż ich rozpoczęcie.';
        return;
    }
    if (tournamentDateValue < startDate) {
        feedback.textContent = 'Data turnieju nie może być wcześniejsza niż rozpoczęcie zapisów.';
        return;
    }

    const maxPlayers = maxPlayersValue ? Number(maxPlayersValue) : null;
    if (maxPlayers !== null && (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 1000)) {
        feedback.textContent = 'Limit musi być liczbą całkowitą od 2 do 1000.';
        return;
    }

    try {
        if (button) button.disabled = true;
        feedback.textContent = 'Tworzenie turnieju...';

        const { error } = await supabaseClient.from('tournaments').insert({
            name,
            registration_start: startDate.toISOString(),
            registration_deadline: deadlineDate.toISOString(),
            tournament_date: tournamentDateValue.toISOString(),
            max_players: maxPlayers
        });

        if (error) throw error;

        feedback.textContent = 'Turniej został utworzony pomyślnie!';
        form.reset();
        hideCreateTournamentForm();
        await loadTournaments();
    } catch (error) {
        console.error('Tworzenie turnieju:', error);
        feedback.textContent = 'Nie udało się utworzyć turnieju: ' + error.message;
    } finally {
        if (button) button.disabled = false;
    }
});
