/* Turniej Darta – wspólne konto i jedna sesja Supabase dla zawodnika oraz organizatora. */
(() => {
  const client = window.turniejSupabaseClient;
  const root = document.getElementById('playerAccountArea');
  if (!client || !root) return;
  const $ = id => document.getElementById(id);
  const say = (id, message, error = false) => {
    const el = $(id); if (el) { el.textContent = message || ''; el.classList.toggle('error', !!error); }
  };
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let currentUser = null;
  let isOrganizer = false;

  function hideLegacyOrganizerLogin() { $('refereeLogin')?.classList.add('hidden'); }
  function displaySignedOut(message = '') {
    currentUser = null; isOrganizer = false;
    $('playerSignedIn')?.classList.add('hidden');
    $('playerSignIn')?.classList.remove('hidden');
    $('playerSignUp')?.classList.add('hidden');
    $('refereeAdminContent')?.classList.add('hidden');
    hideLegacyOrganizerLogin();
    say('playerAccountFeedback', message, false);
    if (message) { const box = $('playerAccountFeedback'); if (box) box.classList.add('info'); }
  }
  function addModeControls() {
    const panel = $('playerSignedIn');
    if (!panel || $('accountModeControls')) return;
    const controls = document.createElement('div');
    controls.id = 'accountModeControls';
    controls.className = 'notice';
    controls.innerHTML = '<strong>Twoje konto</strong><p id="accountModeStatus">Panel zawodnika</p><div class="role-buttons"><button type="button" class="secondary hidden" id="switchOrganizerMode">🔐 Panel organizatora</button><button type="button" class="danger" id="sharedSignOut">Wyloguj z konta</button></div>';
    panel.insertBefore(controls, panel.firstChild);
    $('switchOrganizerMode').addEventListener('click', openOrganizer);
    $('sharedSignOut').addEventListener('click', signOut);
  }
  async function checkOrganizerRole() {
    const { data, error } = await client.rpc('has_role', { required_role: 'organizer' });
    if (error) { console.warn('Nie udało się sprawdzić roli organizatora:', error.message); return false; }
    return data === true;
  }
  async function loadAvailablePlayerTournaments(playerId, registrations = []) {
    const box = $('availablePlayerTournaments');
    if (!box) return;
    if (!playerId) { box.innerHTML = '<p>Najpierw potrzebny jest przypisany profil zawodnika.</p>'; return; }
    box.textContent = 'Sprawdzanie dostępnych turniejów...';
    const now = Date.now();
    const { data, error } = await client.from('tournaments')
      .select('id,name,status,registration_open,registration_start,registration_deadline,tournament_date,max_players')
      .eq('status', 'registration').eq('registration_open', true).order('tournament_date');
    if (error) { box.innerHTML = `<p class="error">Nie udało się pobrać turniejów: ${escapeHtml(error.message)}</p>`; return; }
    const already = new Set((registrations || []).filter(r => ['pending','approved'].includes(r.status)).map(r => r.tournament_id));
    const available = (data || []).filter(t =>
      (!t.registration_start || new Date(t.registration_start).getTime() <= now) &&
      (!t.registration_deadline || new Date(t.registration_deadline).getTime() >= now)
    );
    if (!available.length) { box.innerHTML = '<p>Obecnie nie ma otwartych zapisów.</p>'; return; }
    box.innerHTML = available.map(t => {
      const date = t.tournament_date ? new Date(t.tournament_date).toLocaleString('pl-PL') : 'Termin nieustalony';
      const registered = already.has(t.id);
      return `<article class="notice player-tournament-card"><b>${escapeHtml(t.name)}</b><p>Termin: ${escapeHtml(date)}</p><p>${t.max_players ? `Limit uczestników: ${Number(t.max_players)}` : 'Bez limitu uczestników'}</p>${registered ? '<p class="profile-status">✓ Masz już zgłoszenie do tego turnieju</p>' : `<button type="button" class="player-register-button" data-tournament-id="${escapeHtml(t.id)}">Zapisz się</button>`}</article>`;
    }).join('');
    box.querySelectorAll('.player-register-button').forEach(button => button.addEventListener('click', async () => {
      const tournamentId = button.dataset.tournamentId;
      button.disabled = true;
      say('playerRegistrationFeedback', 'Wysyłanie zgłoszenia...');
      try {
        const { data: result, error: submitError } = await client.rpc('submit_registration_for_current_player', { p_tournament_id: tournamentId });
        if (submitError) throw submitError;
        if (!result?.success) throw new Error(result?.message || 'Nie udało się zapisać na turniej.');
        say('playerRegistrationFeedback', result.message || 'Zgłoszenie zostało wysłane.');
        await loadProfileAndEntries(currentUser, { preservePanel: true });
      } catch (err) {
        say('playerRegistrationFeedback', err.message || 'Nie udało się wysłać zgłoszenia.', true);
        button.disabled = false;
      }
    }));
  }
  async function loadProfileAndEntries(user, options = {}) {
    const preservePanel = options.preservePanel === true;
    currentUser = user;
    hideLegacyOrganizerLogin();
    $('playerSignIn')?.classList.add('hidden');
    $('playerSignUp')?.classList.add('hidden');
    $('playerSignedIn')?.classList.remove('hidden');
    $('playerAccountEmail').textContent = user.email || '—';
    addModeControls();
    isOrganizer = await checkOrganizerRole();
    $('switchOrganizerMode')?.classList.toggle('hidden', !isOrganizer);
    const { data: profile, error: profileError } = await client.from('players')
      .select('id,first_name,last_name,club_name,nickname,is_active')
      .eq('user_id', user.id).maybeSingle();
    if (profileError) {
      say('playerAccountFeedback', 'Zalogowano, ale nie udało się pobrać profilu: ' + profileError.message, true);
      $('playerProfileSummary').textContent = '';
      $('myTournamentList').innerHTML = '<p>Nie można pobrać danych profilu.</p>';
    } else if (!profile) {
      $('playerProfileSummary').innerHTML = isOrganizer
        ? '<p>Konto organizatora nie ma przypisanego profilu zawodnika.</p>'
        : '<p>Brak przypisanego profilu zawodnika. Skontaktuj się z organizatorem.</p>';
      $('myTournamentList').innerHTML = '<p>Brak powiązanych zgłoszeń.</p>'; $('availablePlayerTournaments').innerHTML = '<p>Konto nie ma przypisanego profilu zawodnika.</p>';
    } else {
      $('playerProfileSummary').innerHTML = `<div class="player-profile-details"><h4>Twoje dane</h4><dl><div><dt>Imię i nazwisko</dt><dd>${escapeHtml(profile.first_name)} ${escapeHtml(profile.last_name)}</dd></div><div><dt>Klub</dt><dd>${escapeHtml(profile.club_name || 'Brak')}</dd></div><div><dt>Nick</dt><dd>${escapeHtml(profile.nickname || '—')}</dd></div><div><dt>Adres e-mail</dt><dd>${escapeHtml(user.email || '—')}</dd></div></dl><p class="profile-status">Status profilu: ${profile.is_active ? 'Aktywny' : 'Nieaktywny'}</p></div>`;
      const pf = $('playerProfileEditForm'); if (pf) { pf.elements.first_name.value = profile.first_name || ''; pf.elements.last_name.value = profile.last_name || ''; pf.elements.club_name.value = profile.club_name || ''; pf.elements.nickname.value = profile.nickname || ''; }
      const { data: regs, error: regError } = await client.from('registrations')
        .select('id,status,submitted_at,tournament_id,tournament:tournaments(id,name,status,tournament_date)')
        .eq('player_id', profile.id).order('submitted_at', { ascending: false });
      await loadAvailablePlayerTournaments(profile.id, regs || []);
      if (regError) $('myTournamentList').innerHTML = `<p class="error">Nie udało się pobrać turniejów: ${escapeHtml(regError.message)}</p>`;
      else {
        const statusText = {pending:'Oczekuje na zatwierdzenie', approved:'Zatwierdzony', rejected:'Odrzucony'};
        $('myTournamentList').innerHTML = (regs || []).length ? regs.map(r => {
          const t = r.tournament || {};
          const date = t.tournament_date ? new Date(t.tournament_date).toLocaleString('pl-PL') : 'Termin nieustalony';
          return `<article class="notice"><b>${escapeHtml(t.name || 'Turniej')}</b><p>Termin: ${escapeHtml(date)}</p><p>Status zgłoszenia: ${escapeHtml(statusText[r.status] || r.status)}</p><p>Status turnieju: ${escapeHtml(t.status || '—')}</p></article>`;
        }).join('') : '<p>Nie masz jeszcze zgłoszeń do turniejów.</p>';
      }
    }
    $('accountModeStatus').textContent = 'Panel zawodnika' + (isOrganizer ? ' • konto ma również uprawnienia organizatora' : '');
    const oldAdminButton = document.querySelector('#refereeAdminContent .panel-heading button[onclick="refereeLogout()"]');
    if (oldAdminButton) oldAdminButton.textContent = '🎯 Panel zawodnika';
    const adminHeading = document.querySelector('#refereeAdminContent .panel-heading');
    if (adminHeading && !$('organizerGlobalSignOut')) {
      const logout = document.createElement('button'); logout.type = 'button'; logout.id = 'organizerGlobalSignOut'; logout.className = 'danger'; logout.textContent = 'Wyloguj z konta'; logout.addEventListener('click', signOut); adminHeading.appendChild(logout);
    }
    hideLegacyOrganizerLogin();
    if (preservePanel) return;
    if (isOrganizer) {
      await window.verifyRefereePermission();
    } else {
      window.openPanel('playerPanel');
    }
  }
  async function refresh() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) { displaySignedOut(); return; }
    await loadProfileAndEntries(data.session.user);
  }
  async function openOrganizer() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) { window.openPanel('playerPanel'); say('playerAccountFeedback', 'Zaloguj się na wspólne konto, aby wybrać panel.'); return false; }
    const allowed = await checkOrganizerRole();
    if (!allowed) { window.openPanel('playerPanel'); say('playerAccountFeedback', 'To konto nie ma uprawnień organizatora.'); return false; }
    isOrganizer = true;
    $('switchOrganizerMode')?.classList.remove('hidden');
    $('accountModeStatus').textContent = 'Panel organizatora';
    const ok = await window.verifyRefereePermission();
    return ok;
  }
  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) { say('playerAccountFeedback', error.message, true); return; }
    displaySignedOut('Wylogowano z konta.');
    window.openPanel('homePanel');
  }
  $('playerShowSignUp')?.addEventListener('click', () => {
    $('playerSignIn')?.classList.add('hidden'); $('playerSignUp')?.classList.remove('hidden'); say('playerAccountFeedback', '');
  });
  $('playerShowSignIn')?.addEventListener('click', () => {
    $('playerSignUp')?.classList.add('hidden'); $('playerSignIn')?.classList.remove('hidden'); say('playerAccountFeedback', '');
  });
  $('playerSignUpForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.currentTarget, btn = f.querySelector('button[type="submit"]');
    const first = f.elements.first_name.value.trim(), last = f.elements.last_name.value.trim();
    const email = f.elements.email.value.trim(), password = f.elements.password.value;
    if (btn) btn.disabled = true; say('playerAccountFeedback', 'Tworzenie konta...');
    try {
      const { data, error } = await client.auth.signUp({ email, password, options: { data: {
        first_name: first, last_name: last, nickname: f.elements.nickname.value.trim() || null,
        club_name: f.elements.club_name.value.trim() || 'Brak'
      }}});
      if (error) throw error;
      if (data.session) await loadProfileAndEntries(data.user);
      else say('playerAccountFeedback', 'Konto utworzone. Sprawdź pocztę i potwierdź adres e-mail, a następnie zaloguj się.');
      f.reset();
    } catch (err) { say('playerAccountFeedback', err.message || 'Nie udało się utworzyć konta.', true); }
    finally { if (btn) btn.disabled = false; }
  });
  $('playerSignInForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget, btn=f.querySelector('button[type="submit"]');
    if(btn)btn.disabled=true; say('playerAccountFeedback','Logowanie...');
    try { const {data,error}=await client.auth.signInWithPassword({email:f.elements.email.value.trim(),password:f.elements.password.value}); if(error)throw error; await loadProfileAndEntries(data.user); f.reset(); }
    catch(err){say('playerAccountFeedback',err.message || 'Nie udało się zalogować.',true)} finally {if(btn)btn.disabled=false}
  });
  $('playerForgotPassword')?.addEventListener('click', async () => {
    const email = $('playerSignInForm')?.elements.email.value.trim();
    if(!email){say('playerAccountFeedback','Najpierw wpisz adres e-mail w formularzu logowania.');return;}
    say('playerAccountFeedback','Wysyłanie linku do zmiany hasła...');
    const {error}=await client.auth.resetPasswordForEmail(email);
    say('playerAccountFeedback',error ? error.message : 'Jeśli konto istnieje, wysłaliśmy link do zmiany hasła.');
  });
  $('playerProfileEditForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget, btn=f.querySelector('button[type="submit"]');
    if (!currentUser) return; if(btn)btn.disabled=true; say('playerAccountFeedback','Zapisywanie profilu...');
    try { const values={first_name:f.elements.first_name.value.trim(),last_name:f.elements.last_name.value.trim(),club_name:f.elements.club_name.value.trim()||'Brak',nickname:f.elements.nickname.value.trim()||null};
      const {error}=await client.from('players').update(values).eq('user_id',currentUser.id); if(error)throw error;
      await loadProfileAndEntries(currentUser); say('playerAccountFeedback','Profil został zaktualizowany.');
    } catch(err){say('playerAccountFeedback',err.message||'Nie udało się zapisać profilu.',true)} finally{if(btn)btn.disabled=false}
  });
  $('playerPasswordForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const f=e.currentTarget, btn=f.querySelector('button[type="submit"]'); const pw=f.elements.password.value;
    if(pw.length<8 || pw!==f.elements.confirmPassword.value){say('playerAccountFeedback','Hasła muszą być identyczne i mieć co najmniej 8 znaków.',true);return}
    if(btn)btn.disabled=true; say('playerAccountFeedback','Zmiana hasła...');
    try { const {error}=await client.auth.updateUser({password:pw}); if(error)throw error; f.reset(); say('playerAccountFeedback','Hasło zostało zmienione.'); }
    catch(err){say('playerAccountFeedback',err.message||'Nie udało się zmienić hasła.',true)} finally{if(btn)btn.disabled=false}
  });
  $('playerDeleteAccount')?.addEventListener('click', async () => {
    if (!currentUser) return;
    const confirmation = prompt('Trwałe usunięcie konta jest nieodwracalne. Wpisz USUŃ, aby potwierdzić.');
    if (confirmation !== 'USUŃ') return;
    const button = $('playerDeleteAccount');
    if (button) button.disabled = true;
    say('Usuwanie konta i anonimizowanie historii turniejów...');
    try {
      const { data, error } = await client.functions.invoke('delete-player-account', { body: { action: 'self' } });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || 'Nie udało się usunąć konta.');
      await client.auth.signOut();
      displaySignedOut('Konto zostało trwale usunięte. Wyniki turniejów pozostawiono w formie anonimowej.');
      window.openPanel('homePanel');
    } catch (err) {
      say(err.message || 'Nie udało się usunąć konta.', true);
      if (button) button.disabled = false;
    }
  });

  // Stary przycisk wylogowania zawodnika korzysta z tej samej sesji co organizator.
  $('playerSignOut')?.addEventListener('click', signOut);
  client.auth.onAuthStateChange((_event, session) => {
    if (!session) displaySignedOut();
    else { currentUser = session.user; }
  });
  window.TurniejAccounts = {
    openOrganizer,
    showMessage: message => say('playerAccountFeedback', message),
    handleSignedOut: message => { displaySignedOut(message); window.openPanel('playerPanel'); }
  };
  hideLegacyOrganizerLogin();
  refresh();
})();
